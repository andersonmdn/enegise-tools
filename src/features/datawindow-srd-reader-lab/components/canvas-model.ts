import type { Geometry, LabBand, LabElement } from '../model/types'
export type { CreateKind } from '../edit/templates'

/** Tipos e funções do desenho usados também pela área de trabalho e pela árvore. */

/** Como um clique muda a seleção. */
export type SelectMode = 'replace' | 'toggle' | 'range'

export function selectModeOf(event: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): SelectMode {
  if (event.ctrlKey || event.metaKey) return 'toggle'
  if (event.shiftKey) return 'range'
  return 'replace'
}

/**
 * Ponto inicial e, se o usuário arrastou, ponto final, em unidades nativas relativas à banda.
 * Sem arraste, quem cria usa o tamanho do modelo.
 */
export interface CreateShape {
  readonly x: number
  readonly y: number
  readonly x2: number | null
  readonly y2: number | null
}

/**
 * Alvo do botão direito no desenho, pelo mesmo hit testing do clique (`pickAt`): um controle
 * (no GroupBox, só a borda e o título contam) ou o ponto vazio de uma banda, em unidades
 * nativas relativas a ela.
 */
export type CanvasContextTarget =
  | { readonly kind: 'element'; readonly id: string }
  | { readonly kind: 'band'; readonly bandId: string; readonly x: number; readonly y: number }

/** Sem altura no SRD, a banda vai até o controle mais baixo; o diagnóstico avisa. */
export function bandHeight(band: LabBand, elementsById: ReadonlyMap<string, LabElement>): number {
  if (band.height !== null) return band.height
  const drawn = band.elementIds.map((id) => elementsById.get(id)?.geometry).filter((g): g is Geometry => !!g)
  return Math.max(0, ...drawn.map(bottomOf))
}

function bottomOf(geometry: Geometry): number {
  return geometry.kind === 'box' ? geometry.y + geometry.height : Math.max(geometry.y1, geometry.y2)
}

/** Retângulo em pixels de tela, relativo à folha. */
export interface HitRect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

/** Controle desenhado candidato a receber um clique, na ordem do desenho (o último fica por cima). */
export interface HitCandidate {
  readonly id: string
  readonly rect: HitRect
  readonly groupbox: boolean
  /** GroupBox: altura da faixa do título, em pixels de tela, onde ele também é selecionável. */
  readonly titleBand: number
}

/** Largura da borda do GroupBox, em pixels de tela, que seleciona o próprio GroupBox. */
export const GROUPBOX_EDGE_PX = 6

function contains(rect: HitRect, x: number, y: number): boolean {
  return x >= rect.left && x <= rect.left + rect.width && y >= rect.top && y <= rect.top + rect.height
}

/** O ponto está na borda ou na faixa do título do GroupBox, e não no interior? */
export function onGroupBoxEdge(candidate: HitCandidate, x: number, y: number, edge = GROUPBOX_EDGE_PX): boolean {
  const { rect } = candidate
  if (!contains(rect, x, y)) return false
  return (
    x <= rect.left + edge ||
    x >= rect.left + rect.width - edge ||
    y <= rect.top + Math.max(candidate.titleBand, edge) ||
    y >= rect.top + rect.height - edge
  )
}

/**
 * Hit testing do desenho. O GroupBox é uma moldura de agrupamento: o interior deixa o clique
 * passar para os controles dentro dele. Ordem de prioridade:
 * 1. o controle comum (não GroupBox) de cima que contém o ponto;
 * 2. o GroupBox de cima cuja borda ou título contém o ponto;
 * 3. nenhum (`null`): o clique vale como clique no fundo da banda (seleção por área, criação).
 */
export function pickAt(candidates: readonly HitCandidate[], x: number, y: number): string | null {
  for (let index = candidates.length - 1; index >= 0; index--) {
    const candidate = candidates[index]
    if (!candidate.groupbox && contains(candidate.rect, x, y)) return candidate.id
  }
  for (let index = candidates.length - 1; index >= 0; index--) {
    const candidate = candidates[index]
    if (candidate.groupbox && onGroupBoxEdge(candidate, x, y)) return candidate.id
  }
  return null
}

/** Controles com geometria literal podem ser movidos; tipos sem representação, não. */
export function isMovable(element: LabElement): boolean {
  return element.category === 'control' && element.geometry !== null
}
