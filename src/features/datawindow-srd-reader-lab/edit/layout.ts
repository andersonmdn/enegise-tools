import type { Geometry, LabElement } from '../model/types'

/**
 * Arranjo de controles (experimental, etapa 5). Funções puras sobre a geometria **nativa** do
 * SRD: nenhuma conversão para pixels entra aqui. Como a conversão de cada eixo é linear, alinhar
 * e distribuir em unidades nativas dá o mesmo resultado visual, sem arredondar duas vezes.
 *
 * Resultados são inteiros (o SRD só aceita inteiros); as posições da distribuição são
 * arredondadas a partir do acumulado, para o erro não crescer ao longo da fila.
 */

/** Banda que cresce com os controles (regra em `band-fit.ts`). */
export const GROWABLE_BAND = 'detail'

export type AlignEdge = 'left' | 'hcenter' | 'right' | 'top' | 'vmiddle' | 'bottom'
export type Axis = 'horizontal' | 'vertical'
export type Dimension = 'width' | 'height'

export interface Placed {
  readonly id: string
  readonly band: string
  readonly geometry: Geometry
}

export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** Retângulo ocupado: o próprio box, ou o que envolve uma linha. */
export function boundsOf(geometry: Geometry): Box {
  if (geometry.kind === 'box') return geometry
  return {
    x: Math.min(geometry.x1, geometry.x2),
    y: Math.min(geometry.y1, geometry.y2),
    width: Math.abs(geometry.x2 - geometry.x1),
    height: Math.abs(geometry.y2 - geometry.y1),
  }
}

export function translate(geometry: Geometry, dx: number, dy: number): Geometry {
  if (dx === 0 && dy === 0) return geometry
  if (geometry.kind === 'box') return { ...geometry, x: geometry.x + dx, y: geometry.y + dy }
  return { kind: 'line', x1: geometry.x1 + dx, y1: geometry.y1 + dy, x2: geometry.x2 + dx, y2: geometry.y2 + dy }
}

/** Só controles desenhados com geometria literal participam de operações de posição. */
export function placedOf(elements: readonly LabElement[]): Placed[] {
  return elements
    .filter((element) => element.category === 'control' && element.geometry !== null && element.band !== null)
    .map((element) => ({ id: element.id, band: element.band!.toLowerCase(), geometry: element.geometry! }))
}

/**
 * Motivo para a operação estar indisponível, ou `null`. Coordenadas Y são relativas à banda:
 * alinhar ou distribuir controles de bandas diferentes misturaria sistemas de coordenadas.
 */
export function layoutProblem(kind: 'align' | 'distribute' | 'equalize', selected: readonly LabElement[], placed: readonly Placed[]): string | null {
  const minimum = kind === 'distribute' ? 3 : 2
  if (selected.length < minimum) return `selecione pelo menos ${minimum} controles`
  if (placed.length !== selected.length) return 'a seleção inclui elementos sem posição literal ou que não são controles desenhados'
  if (kind !== 'equalize' && new Set(placed.map((item) => item.band)).size > 1) {
    return 'os controles estão em bandas diferentes: as coordenadas Y de cada banda não são comparáveis'
  }
  if (kind === 'equalize' && placed.some((item) => item.geometry.kind === 'line')) return 'linhas não têm largura e altura próprias'
  return null
}

/**
 * Alinha à borda ou ao centro do controle de **referência** (o que tem o foco), como no painter
 * do PowerBuilder. Não muda dimensões; o de referência não se move.
 */
export function align(items: readonly Placed[], edge: AlignEdge, referenceId: string): Map<string, Geometry> {
  const reference = items.find((item) => item.id === referenceId) ?? items[0]
  const ref = boundsOf(reference.geometry)
  const out = new Map<string, Geometry>()
  for (const item of items) {
    const box = boundsOf(item.geometry)
    let dx = 0
    let dy = 0
    switch (edge) {
      case 'left':
        dx = ref.x - box.x
        break
      case 'right':
        dx = ref.x + ref.width - (box.x + box.width)
        break
      case 'hcenter':
        dx = Math.round(ref.x + ref.width / 2 - box.width / 2) - box.x
        break
      case 'top':
        dy = ref.y - box.y
        break
      case 'bottom':
        dy = ref.y + ref.height - (box.y + box.height)
        break
      case 'vmiddle':
        dy = Math.round(ref.y + ref.height / 2 - box.height / 2) - box.y
        break
    }
    if (dx !== 0 || dy !== 0) out.set(item.id, translate(item.geometry, dx, dy))
  }
  return out
}

/**
 * Espaços iguais entre controles vizinhos no eixo, dentro dos limites da seleção: o primeiro e
 * o último ficam onde estão. Ordem pela posição inicial no eixo (empate: ordem da seleção).
 */
export function distribute(items: readonly Placed[], axis: Axis): Map<string, Geometry> {
  const start = (box: Box) => (axis === 'horizontal' ? box.x : box.y)
  const size = (box: Box) => (axis === 'horizontal' ? box.width : box.height)
  const sorted = items.map((item, order) => ({ item, box: boundsOf(item.geometry), order })).sort((a, b) => start(a.box) - start(b.box) || a.order - b.order)
  const first = start(sorted[0].box)
  const last = sorted.at(-1)!
  const end = start(last.box) + size(last.box)
  const occupied = sorted.reduce((sum, entry) => sum + size(entry.box), 0)
  const gap = (end - first - occupied) / (sorted.length - 1)

  const out = new Map<string, Geometry>()
  let cursor = first
  sorted.forEach((entry, index) => {
    const target = index === sorted.length - 1 ? start(entry.box) : Math.round(cursor)
    const delta = target - start(entry.box)
    if (delta !== 0) out.set(entry.item.id, axis === 'horizontal' ? translate(entry.item.geometry, delta, 0) : translate(entry.item.geometry, 0, delta))
    cursor += size(entry.box) + gap
  })
  return out
}

/** Iguala largura ou altura à do controle de referência; a posição (canto superior esquerdo) não muda. */
export function equalize(items: readonly Placed[], dimension: Dimension, referenceId: string): Map<string, Geometry> {
  const reference = items.find((item) => item.id === referenceId) ?? items[0]
  if (reference.geometry.kind !== 'box') return new Map()
  const value = reference.geometry[dimension]
  const out = new Map<string, Geometry>()
  for (const item of items) {
    if (item.geometry.kind !== 'box' || item.geometry[dimension] === value) continue
    out.set(item.id, { ...item.geometry, [dimension]: value })
  }
  return out
}

/**
 * Desloca todos pela mesma distância, limitada para nenhum controle passar da borda esquerda
 * ou superior, nem do fim da sua banda (controles já fora desses limites não restringem).
 * A banda Detail não limita para baixo: ela cresce com o controle (`band-fit.ts`).
 * Mantém as distâncias relativas entre eles.
 */
export function clampDelta(items: readonly Placed[], dx: number, dy: number, bandHeights: ReadonlyMap<string, number>): [number, number] {
  let minDx = -Infinity
  let minDy = -Infinity
  let maxDy = Infinity
  for (const item of items) {
    const box = boundsOf(item.geometry)
    if (box.x >= 0) minDx = Math.max(minDx, -box.x)
    if (box.y >= 0) minDy = Math.max(minDy, -box.y)
    const height = item.band === GROWABLE_BAND ? undefined : bandHeights.get(item.band)
    if (height !== undefined && box.y >= 0 && box.y <= height - 1) maxDy = Math.min(maxDy, height - 1 - box.y)
  }
  return [Math.max(dx, minDx), Math.min(Math.max(dy, minDy), Math.max(maxDy, minDy))]
}

export function moveAll(items: readonly Placed[], dx: number, dy: number): Map<string, Geometry> {
  const out = new Map<string, Geometry>()
  if (dx === 0 && dy === 0) return out
  for (const item of items) out.set(item.id, translate(item.geometry, dx, dy))
  return out
}

export type Handle = 'nw' | 'n' | 'ne' | 'w' | 'e' | 'sw' | 's' | 'se'

/** Mesma variação de tamanho (pela alça) para cada box; linhas não são redimensionadas. */
export function resizeAll(items: readonly Placed[], handle: Handle, dx: number, dy: number): Map<string, Geometry> {
  const out = new Map<string, Geometry>()
  for (const item of items) {
    const base = item.geometry
    if (base.kind !== 'box') continue
    let { x, y, width, height } = base
    if (handle.includes('e')) width = Math.max(1, base.width + dx)
    if (handle.includes('s')) height = Math.max(1, base.height + dy)
    if (handle.includes('w')) {
      width = Math.max(1, base.width - dx)
      x = base.x + base.width - width
    }
    if (handle.startsWith('n')) {
      height = Math.max(1, base.height - dy)
      y = base.y + base.height - height
    }
    if (x !== base.x || y !== base.y || width !== base.width || height !== base.height) out.set(item.id, { kind: 'box', x, y, width, height })
  }
  return out
}

/**
 * Etapa 7, mudança de banda: desloca o grupo de (dx, dy) e o encaixa na banda de destino, com
 * `targetHeight` unidades nativas de altura. Mantém as distâncias relativas; o grupo é empurrado
 * para dentro (X e Y nunca negativos; a base não passa do fim da banda, salvo se o grupo for mais
 * alto que ela, quando fica encostado no topo). Coordenadas em inteiros nativos.
 */
export function relocate(items: readonly Placed[], dx: number, dy: number, targetHeight: number): Map<string, Geometry> {
  const out = new Map<string, Geometry>()
  if (items.length === 0) return out
  const boxes = items.map((item) => boundsOf(translate(item.geometry, dx, dy)))
  const left = Math.min(...boxes.map((box) => box.x))
  const top = Math.min(...boxes.map((box) => box.y))
  const bottom = Math.max(...boxes.map((box) => box.y + box.height))
  const shiftX = left < 0 ? -left : 0
  let shiftY = bottom > targetHeight ? targetHeight - bottom : 0
  if (top + shiftY < 0) shiftY = -top
  for (const item of items) {
    const moved = translate(item.geometry, dx + shiftX, dy + shiftY)
    out.set(item.id, roundGeometry(moved))
  }
  return out
}

function roundGeometry(geometry: Geometry): Geometry {
  return geometry.kind === 'box'
    ? { ...geometry, x: Math.round(geometry.x), y: Math.round(geometry.y) }
    : { kind: 'line', x1: Math.round(geometry.x1), y1: Math.round(geometry.y1), x2: Math.round(geometry.x2), y2: Math.round(geometry.y2) }
}
