import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { cn } from '@/lib/utils'
import { bottomOf, detailFitMargin, detailHeightFor } from '../edit/band-fit'
import { clampDelta, GROWABLE_BAND, moveAll, placedOf, relocate, resizeAll, type Handle, type Placed } from '../edit/layout'
import { elementTitle } from '../model/labels'
import type { Geometry, LabBand, LabDocument, LabElement } from '../model/types'
import { findAttr, integerAttr } from '../model/values'
import { REFERENCE_COLORS, resolveBackground, resolveBandColor, resolvePaperColor, resolveTextColor } from '../rendering/colors'
import { cssBorderStyle, cssFill, shapeLook, svgDashArray } from '../rendering/shapes'
import { editStyle, type CheckBoxLook, type RadioLook } from '../rendering/edit-style'
import { borderCss, borderKind, outsideFrame, reliefShadow, reliefUnit, staticInteger, textLook, type TextLook } from '../rendering/typography'
import { fromDisplayX, fromDisplayY, toDisplayStroke, toDisplayX, toDisplayY, type UnitScale } from '../rendering/units'
import { bandHeight, isMovable, pickAt, selectModeOf, type CanvasContextTarget, type CreateKind, type CreateShape, type HitCandidate, type SelectMode } from './canvas-model'
import { GUTTER } from './zoom'

/**
 * Área de desenho no layout do protótipo: régua horizontal, faixa de bandas com régua vertical
 * e a folha. As medidas do SRD passam pela camada de unidades (`rendering/units.ts`), que as
 * converte para pixels CSS a 100%; o zoom é uma escala aplicada depois, separada da conversão.
 * Cores (`rendering/colors.ts`) e tipografia (`rendering/typography.ts`) vêm das camadas centrais;
 * as cores do sistema e a relação PBU/pixel são as dos perfis de referência (V-03 e V-04
 * pendentes): o desenho é aproximado.
 *
 * Variantes: `design` (edição, com réguas e grade), `view` (visualização, só a faixa de bandas),
 * `present` (apresentação: só a folha, sem marcas do editor, controles invisíveis ocultos) e
 * `export` (igual à apresentação, sem seleção, para imagem e impressão).
 *
 * Seleção: clique seleciona; Ctrl/Cmd + clique acrescenta ou retira; Shift + clique seleciona o
 * intervalo na ordem de navegação; arrastar no fundo seleciona por área. Arrastar um controle
 * selecionado move a seleção inteira; clicar nele sem arrastar seleciona só ele. A **referência**
 * (foco dos comandos, com as alças) é o último controle acrescentado à seleção.
 *
 * Mover e redimensionar com o mouse só mostra uma prévia durante o gesto (Esc cancela); ao
 * soltar, a nova geometria de todos os selecionados vai para o caminho de edição comum
 * (`onGeometries`), já convertida para a unidade nativa: tela → sem zoom → unidade do SRD.
 */

const V_RULER = 18
const BAND_STRIP = GUTTER - V_RULER
/** Movimento mínimo, em pixels de tela, para um clique virar arraste. */
const DRAG_THRESHOLD = 3
/** Linha fina seria quase impossível de clicar. */
const MIN_HIT = 6
/** Cores literais: pertencem ao documento, e a folha é igual nos dois temas. */
const PAPER = { ink: '#1f2937', faint: '#6b7280', edge: '#9aa4b1', face: '#eef1f4', accent: 'rgb(var(--accent))' }

export type CanvasVariant = 'design' | 'view' | 'present' | 'export'

const HANDLES: readonly { readonly id: Handle; readonly left: number; readonly top: number; readonly cursor: string }[] = [
  { id: 'nw', left: 0, top: 0, cursor: 'nwse-resize' },
  { id: 'n', left: 50, top: 0, cursor: 'ns-resize' },
  { id: 'ne', left: 100, top: 0, cursor: 'nesw-resize' },
  { id: 'w', left: 0, top: 50, cursor: 'ew-resize' },
  { id: 'e', left: 100, top: 50, cursor: 'ew-resize' },
  { id: 'sw', left: 0, top: 100, cursor: 'nesw-resize' },
  { id: 's', left: 50, top: 100, cursor: 'ns-resize' },
  { id: 'se', left: 100, top: 100, cursor: 'nwse-resize' },
]

interface DesignCanvasProps {
  document: LabDocument
  elementsById: ReadonlyMap<string, LabElement>
  /** Largura da folha em pixels CSS a 100% (já convertida). */
  width: number
  /** Conversão da unidade do DataWindow para pixels CSS; o zoom não entra nela. */
  scale: UnitScale
  zoom: number
  showGrid: boolean
  selectedIds: ReadonlySet<string>
  /** Referência da seleção: recebe as alças e o foco dos comandos de teclado. */
  primaryId: string | null
  /** Ferramenta de criação ativa: o clique ou arraste numa banda cria o controle. */
  tool: CreateKind | null
  onSelect: (id: string, mode: SelectMode) => void
  /** Seleção por área: controles desenhados que tocam o retângulo. */
  onSelectArea: (ids: readonly string[], additive: boolean) => void
  /** Nova geometria dos controles, em unidades do SRD; uma operação só. */
  onGeometries: (changes: ReadonlyMap<string, Geometry>, label: string) => void
  onCreate: (kind: CreateKind, bandId: string, shape: CreateShape) => void
  /**
   * Etapa 7: arraste solto em outra banda. Geometria já relativa à banda de destino, em unidades
   * nativas; quem recebe grava banda e posição numa operação só.
   */
  onMoveToBand: (changes: ReadonlyMap<string, Geometry>, bandId: string) => void
  /**
   * Botão direito na folha: o alvo (pelo hit testing do clique) e o ponto da janela. Sem esta
   * função, o menu nativo do navegador continua valendo.
   */
  onContextMenu?: (target: CanvasContextTarget, point: { readonly x: number; readonly y: number }) => void
  /** Sem mover, redimensionar nem criar: só seleção. */
  readOnly?: boolean
  variant?: CanvasVariant
}

interface Rect {
  readonly left: number
  readonly top: number
  readonly width: number
  readonly height: number
}

type Gesture =
  | {
      readonly type: 'move' | 'resize'
      readonly handle: Handle | null
      readonly base: readonly Placed[]
      readonly startX: number
      readonly startY: number
      /** Banda sob o ponteiro no início do gesto: o arraste muda de banda só quando o ponteiro sai dela. */
      readonly startBand: number
      active: boolean
    }
  | { readonly type: 'area'; readonly x: number; readonly y: number; readonly additive: boolean; active: boolean }
  | { readonly type: 'create'; readonly kind: CreateKind; readonly band: number; readonly x: number; readonly y: number; active: boolean }

export function DesignCanvas(props: DesignCanvasProps) {
  const { document, elementsById, width, scale, zoom, selectedIds, primaryId, onSelect, onSelectArea, onGeometries, onCreate, onMoveToBand } = props
  const variant = props.variant ?? 'design'
  const readOnly = props.readOnly === true || variant === 'present' || variant === 'export'
  const tool = readOnly ? null : props.tool
  const showGrid = props.showGrid && variant === 'design'
  const bare = variant === 'present' || variant === 'export'
  const paperColor = resolvePaperColor(document.elements.find((element) => element.category === 'document') ?? null)
  const paperRef = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<ReadonlyMap<string, Geometry> | null>(null)
  const [band, setBand] = useState<(Rect & { readonly kind: 'area' | 'create' }) | null>(null)
  /** Banda de destino destacada durante um arraste que muda de banda. */
  const [dropBand, setDropBand] = useState<string | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const pointerHandled = useRef(false)
  /** O último pointerdown caiu no interior vazio de um GroupBox e seguiu para o fundo. */
  const passThrough = useRef(false)
  const fitMargin = detailFitMargin(scale)
  /**
   * Alturas das bandas com a prévia do gesto: o Detail cresce durante o arraste pela mesma regra
   * que grava a altura ao soltar (`band-fit.ts`), e as bandas seguintes descem junto.
   */
  function heightsFor(moved: ReadonlyMap<string, Geometry> | null): number[] {
    return document.bands.map((item) => {
      const base = bandHeight(item, elementsById)
      if (!moved || item.id !== GROWABLE_BAND) return base
      const touched = item.elementIds.flatMap((id) => (moved.has(id) ? [bottomOf(moved.get(id)!)] : []))
      const bottoms = item.elementIds.flatMap((id) => {
        const geometry = moved.get(id) ?? elementsById.get(id)?.geometry
        return geometry ? [bottomOf(geometry)] : []
      })
      // Altura não literal não é gravada: o desenho só acompanha o controle mais baixo.
      return item.height === null ? Math.max(base, ...bottoms) : detailHeightFor(base, bottoms, touched, fitMargin)
    })
  }
  const heights = heightsFor(preview)
  const total = heights.reduce((sum, height) => sum + height, 0)
  const bandHeights = new Map(document.bands.map((item, index) => [item.id, heights[index]]))
  // Só um controle na ordem do Tab; as setas movem a seleção (ver Workspace).
  const firstDrawn = document.bands.flatMap((item) => item.elementIds).find((id) => elementsById.get(id)?.geometry)
  const tabStop = primaryId && elementsById.get(primaryId)?.geometry ? primaryId : (firstDrawn ?? null)
  const multiple = selectedIds.size > 1

  // Com o teclado já na folha, o foco acompanha a referência.
  useEffect(() => {
    const paper = paperRef.current
    if (!primaryId || !paper?.contains(globalThis.document.activeElement)) return
    paper.querySelector<HTMLElement>(`[data-element-id="${primaryId}"]`)?.focus({ preventScroll: true })
  }, [primaryId])

  // Topo de cada banda na folha, em unidades do SRD; convertido só ao desenhar.
  const topsOf = (list: readonly number[]) => list.map((_, index) => list.slice(0, index).reduce((sum, height) => sum + height, 0))
  const tops = topsOf(heights)
  const sx = (value: number) => toDisplayX(scale, value) * zoom
  const sy = (value: number) => toDisplayY(scale, value) * zoom

  /** Posição do ponteiro na folha, em pixels de tela. */
  function local(event: { clientX: number; clientY: number }): [number, number] {
    const rect = paperRef.current?.getBoundingClientRect()
    return [event.clientX - (rect?.left ?? 0), event.clientY - (rect?.top ?? 0)]
  }

  /** Banda sob `y`; `list` = alturas a usar (as da prévia, durante um gesto). */
  function bandAt(y: number, list: readonly number[] = heights): number {
    const starts = topsOf(list)
    return list.findIndex((height, index) => y >= sy(starts[index]) && y < sy(starts[index] + height))
  }

  /** Acompanha o ponteiro até soltar; Esc cancela sem alterar nada. */
  function track(onMove: (event: PointerEvent) => void, onEnd: (event: PointerEvent, active: boolean) => void) {
    const cleanup = () => {
      globalThis.removeEventListener('pointermove', move)
      globalThis.removeEventListener('pointerup', end)
      globalThis.removeEventListener('pointercancel', end)
      globalThis.removeEventListener('keydown', cancel, true)
    }
    const move = (event: PointerEvent) => onMove(event)
    const end = (event: PointerEvent) => {
      cleanup()
      const current = gesture.current
      if (event.type === 'pointercancel') {
        // Gesto cancelado (rolagem por toque, por exemplo): não sobra estado para o próximo clique.
        passThrough.current = false
        pointerHandled.current = false
      }
      if (current && event.type !== 'pointercancel') {
        if (current.active || current.type === 'create') {
          // O clique será engolido: nada do gesto fica pendente para o próximo clique.
          passThrough.current = false
          pointerHandled.current = false
          // O clique que encerra o gesto não deve chegar ao fundo do desenho e desfazer a seleção.
          const swallow = (click: MouseEvent) => click.stopPropagation()
          globalThis.addEventListener('click', swallow, { capture: true, once: true })
          setTimeout(() => globalThis.removeEventListener('click', swallow, { capture: true }), 0)
        }
        onEnd(event, current.active)
      }
      gesture.current = null
      setPreview(null)
      setBand(null)
      setDropBand(null)
    }
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      event.preventDefault()
      cleanup()
      gesture.current = null
      setPreview(null)
      setBand(null)
      setDropBand(null)
    }
    globalThis.addEventListener('pointermove', move)
    globalThis.addEventListener('pointerup', end)
    globalThis.addEventListener('pointercancel', end)
    globalThis.addEventListener('keydown', cancel, true)
  }

  /** Deslocamento total desde o início do gesto, em unidades nativas: o arredondamento não se acumula. */
  function nativeDelta(current: { startX: number; startY: number }, event: { clientX: number; clientY: number }): [number, number] {
    return toNativeDelta(scale, zoom, event.clientX - current.startX, event.clientY - current.startY)
  }

  function transformAll(current: Extract<Gesture, { type: 'move' | 'resize' }>, event: { clientX: number; clientY: number }) {
    const [dx, dy] = nativeDelta(current, event)
    if (current.type === 'resize') return resizeAll(current.base, current.handle!, dx, dy)
    // Limita à banda só durante o gesto, para os controles não sumirem da vista; o painel aceita qualquer inteiro.
    const [cx, cy] = clampDelta(current.base, dx, dy, bandHeights)
    return moveAll(current.base, cx, cy)
  }

  /**
   * Banda sob o ponteiro, quando é outra que não a dos controles arrastados (todos precisam estar
   * na mesma banda declarada); `null` = o arraste fica na banda de origem.
   */
  function targetBand(current: Extract<Gesture, { type: 'move' | 'resize' }>, event: { clientX: number; clientY: number }) {
    const source = new Set(current.base.map((item) => item.band))
    if (source.size !== 1) return null
    const sourceIndex = document.bands.findIndex((item) => item.id === current.base[0].band)
    // Com o Detail crescendo junto com o arraste, o ponteiro continua nele em vez de cair na banda seguinte.
    const index = bandAt(local(event)[1], heightsFor(transformAll(current, event)))
    if (sourceIndex < 0 || index < 0 || index === sourceIndex || index === current.startBand) return null
    return { id: document.bands[index].id, index, sourceIndex }
  }

  /** Geometria na banda de destino: o deslocamento do gesto menos a distância entre os topos das bandas. */
  function crossBand(
    current: Extract<Gesture, { type: 'move' | 'resize' }>,
    event: { clientX: number; clientY: number },
    target: { index: number; sourceIndex: number },
  ) {
    const [dx, dy] = nativeDelta(current, event)
    // O Detail de destino não empurra o grupo para cima: cresce ao gravar (`band-fit.ts`).
    const limit = document.bands[target.index].id === GROWABLE_BAND ? Infinity : heights[target.index]
    return relocate(current.base, dx, dy + tops[target.sourceIndex] - tops[target.index], limit)
  }

  /** `onClickOnly`: chamado se o ponteiro for solto sem arrastar. */
  function startTransform(event: ReactPointerEvent, element: LabElement, handle: Handle | null, onClickOnly?: () => void) {
    if (event.button !== 0 || !isMovable(element) || readOnly) return
    event.stopPropagation()
    const ids = selectedIds.has(element.id) ? [...selectedIds] : [element.id]
    const base = placedOf(ids.map((id) => elementsById.get(id)).filter((item): item is LabElement => !!item && isMovable(item)))
    if (base.length === 0) return
    gesture.current = { type: handle ? 'resize' : 'move', handle, base, startX: event.clientX, startY: event.clientY, startBand: bandAt(local(event)[1]), active: false }
    track(
      (moveEvent) => {
        const current = gesture.current
        if (!current || current.type === 'area' || current.type === 'create') return
        if (!current.active && !beyond(moveEvent.clientX - current.startX, moveEvent.clientY - current.startY)) return
        current.active = true
        setPreview(transformAll(current, moveEvent))
        if (current.type === 'move') setDropBand(targetBand(current, moveEvent)?.id ?? null)
      },
      (endEvent, active) => {
        const current = gesture.current
        if (!active) onClickOnly?.()
        if (!active || !current || current.type === 'area' || current.type === 'create') return
        const target = current.type === 'move' ? targetBand(current, endEvent) : null
        if (target) {
          onMoveToBand(crossBand(current, endEvent, target), target.id)
          return
        }
        const changes = transformAll(current, endEvent)
        if (changes.size > 0) onGeometries(changes, current.type === 'move' ? 'Mover' : 'Redimensionar')
      },
    )
  }

  /** Controles desenhados como candidatos ao clique, na ordem do desenho (pixels de tela na folha). */
  function candidates(): HitCandidate[] {
    return document.bands.flatMap((item, index) =>
      item.elementIds.flatMap((id) => {
        const element = elementsById.get(id)
        if (!element?.geometry || (element.category !== 'control' && element.category !== 'unrepresented')) return []
        const box = displayBox(preview?.get(id) ?? element.geometry)
        const w = Math.max(sx(box.width), 1)
        const h = Math.max(sy(box.height), 1)
        // Mesma área mínima de clique do desenho (linhas finas).
        const padX = Math.max(0, (MIN_HIT - w) / 2)
        const padY = Math.max(0, (MIN_HIT - h) / 2)
        const groupbox = element.control === 'groupbox'
        return [
          {
            id,
            rect: { left: sx(box.x) - padX, top: sy(tops[index]) + sy(box.y) - padY, width: w + padX * 2, height: h + padY * 2 },
            groupbox,
            titleBand: groupbox ? textLook(element, scale).font.px * zoom : 0,
          },
        ]
      }),
    )
  }

  function onControlPointerDown(event: ReactPointerEvent, pressed: LabElement) {
    if (bare) return
    // Com uma ferramenta ativa, o clique segue para a folha e cria o controle ali (também dentro de um GroupBox).
    if (tool || event.button !== 0) return
    // GroupBox: só a borda e o título o selecionam; o interior passa o clique para o controle
    // de dentro ou, sem controle no ponto, para o fundo da banda (seleção por área).
    let element = pressed
    if (pressed.control === 'groupbox') {
      const [x, y] = local(event)
      const hit = pickAt(candidates(), x, y)
      const target = hit === null ? undefined : elementsById.get(hit)
      if (!target) {
        passThrough.current = true
        return
      }
      element = target
    }
    passThrough.current = false
    pointerHandled.current = true
    const mode = selectModeOf(event)
    if (mode !== 'replace') {
      event.stopPropagation()
      onSelect(element.id, mode)
      return
    }
    // Já na seleção múltipla: o arraste move todos; soltar sem arrastar seleciona só este.
    const inGroup = selectedIds.has(element.id) && selectedIds.size > 1
    if (!selectedIds.has(element.id)) onSelect(element.id, 'replace')
    startTransform(event, element, null, inGroup ? () => onSelect(element.id, 'replace') : undefined)
    event.stopPropagation()
  }

  function onPaperPointerDown(event: ReactPointerEvent) {
    // Pointerdown no fundo (ou desviado do interior de um GroupBox): nenhum controle tratou o gesto.
    pointerHandled.current = false
    if (event.button !== 0 || bare) return
    const [x, y] = local(event)
    if (tool) {
      const index = bandAt(y)
      if (index < 0) return
      event.stopPropagation()
      gesture.current = { type: 'create', kind: tool, band: index, x, y, active: false }
    } else {
      gesture.current = { type: 'area', x, y, additive: event.ctrlKey || event.metaKey || event.shiftKey, active: false }
    }
    const rectOf = (to: [number, number], from: { x: number; y: number }): Rect => ({
      left: Math.min(from.x, to[0]),
      top: Math.min(from.y, to[1]),
      width: Math.abs(to[0] - from.x),
      height: Math.abs(to[1] - from.y),
    })
    track(
      (moveEvent) => {
        const current = gesture.current
        if (!current || (current.type !== 'area' && current.type !== 'create')) return
        const point = local(moveEvent)
        if (!current.active && !beyond(point[0] - current.x, point[1] - current.y)) return
        current.active = true
        setBand({ ...rectOf(point, current), kind: current.type })
      },
      (endEvent, active) => {
        const current = gesture.current
        if (!current || (current.type !== 'area' && current.type !== 'create')) return
        const point = local(endEvent)
        // Clique sem arraste com a ferramenta também cria, com o tamanho do modelo.
        if (current.type === 'create') create(current, point, active)
        else if (active) onSelectArea(hits(rectOf(point, current)), current.additive)
      },
    )
  }

  function create(current: Extract<Gesture, { type: 'create' }>, point: [number, number], dragged: boolean) {
    const top = sy(tops[current.band])
    const native = (px: number, py: number): [number, number] => [fromDisplayX(scale, px / zoom), fromDisplayY(scale, (py - top) / zoom)]
    const [x, y] = native(current.x, current.y)
    const [x2, y2] = dragged ? native(point[0], point[1]) : [null, null]
    onCreate(current.kind, document.bands[current.band].id, { x, y, x2, y2 })
  }

  /** Controles desenhados que tocam o retângulo (pixels de tela na folha). */
  function hits(area: Rect): string[] {
    const found: string[] = []
    document.bands.forEach((item, index) => {
      for (const id of item.elementIds) {
        const element = elementsById.get(id)
        if (!element?.geometry || element.category !== 'control') continue
        const box = displayBox(element.geometry)
        const left = sx(box.x)
        const top = sy(tops[index]) + sy(box.y)
        const right = left + Math.max(sx(box.width), 1)
        const bottom = top + Math.max(sy(box.height), 1)
        if (left <= area.left + area.width && right >= area.left && top <= area.top + area.height && bottom >= area.top) found.push(id)
      }
    })
    return found
  }

  /**
   * Clique que chega à folha sem passar por um controle. Quando um controle já tratou o
   * pointerdown, o clique é do mesmo gesto e não pode limpar a seleção: acontece quando o
   * controle selecionado sobe para cima de outro (z-[1]) entre o pointerdown e o pointerup, como
   * um campo escolhido pelo interior de um GroupBox, e o navegador entrega o clique ao ancestral
   * comum dos dois.
   */
  function onPaperClick(event: ReactMouseEvent) {
    passThrough.current = false
    if (!pointerHandled.current) return
    pointerHandled.current = false
    event.stopPropagation()
  }

  function onControlClick(event: ReactMouseEvent, element: LabElement) {
    // Clique de ponteiro (detail > 0) no interior vazio de um GroupBox: segue como clique no
    // fundo (limpa a seleção). Clique de teclado ou leitor de tela nunca é desviado.
    const through = passThrough.current
    passThrough.current = false
    if (through && event.detail > 0) return
    event.stopPropagation()
    if (tool || bare) return
    // Clique sem ponteiro antes (teclado ou leitor de tela): seleciona pelo modificador.
    if (!pointerHandled.current) onSelect(element.id, selectModeOf(event))
    pointerHandled.current = false
  }

  /**
   * Botão direito: o mesmo hit testing do clique. No GroupBox, o interior entrega o alvo ao
   * controle de dentro ou ao fundo da banda; só a borda e o título abrem o menu do GroupBox. O
   * botão direito não inicia gesto nem muda nada do clique esquerdo (`button !== 0` acima).
   */
  function onPaperContextMenu(event: ReactMouseEvent) {
    const handler = props.onContextMenu
    // Durante um arraste, o menu não abre no meio do gesto.
    if (bare || !handler || gesture.current?.active) return
    const [x, y] = local(event)
    const hit = pickAt(candidates(), x, y)
    const point = { x: event.clientX, y: event.clientY }
    if (hit !== null && elementsById.has(hit)) {
      event.preventDefault()
      handler({ kind: 'element', id: hit }, point)
      return
    }
    const index = bandAt(y)
    if (index < 0) return
    event.preventDefault()
    const top = sy(tops[index])
    handler({ kind: 'band', bandId: document.bands[index].id, x: fromDisplayX(scale, x / zoom), y: fromDisplayY(scale, (y - top) / zoom) }, point)
  }

  if (document.bands.length === 0) {
    return <p className="p-4 text-ink-muted">Nenhuma banda declarada: não há área para desenhar.</p>
  }

  const bands = document.bands.map((item, index) => (
    <BandArea
      key={item.id}
      band={item}
      top={sy(tops[index])}
      height={heights[index]}
      scale={scale}
      zoom={zoom}
      elementsById={elementsById}
      selectedIds={bare ? NO_SELECTION : selectedIds}
      primaryId={bare ? null : primaryId}
      multiple={multiple}
      tabStop={bare ? null : tabStop}
      preview={preview}
      dropTarget={dropBand === item.id}
      tool={tool}
      variant={variant}
      readOnly={readOnly}
      surface={paperColor.css ?? REFERENCE_COLORS.paper}
      onPointerDown={onControlPointerDown}
      onClick={onControlClick}
      onSelect={onSelect}
      onResize={(event, element, handle) => startTransform(event, element, handle)}
    />
  ))

  const paper = (
    <div
      ref={paperRef}
      data-testid="design-paper"
      data-variant={variant}
      data-tool={tool ?? undefined}
      onPointerDown={onPaperPointerDown}
      onClick={onPaperClick}
      onContextMenu={onPaperContextMenu}
      className={cn('relative shrink-0 touch-none', variant !== 'export' && 'shadow-[0_1px_4px_rgb(0_0_0/0.28)]')}
      style={{
        width: width * zoom,
        height: sy(total),
        background: paperColor.css ?? REFERENCE_COLORS.paper,
        colorScheme: 'light',
        color: PAPER.ink,
        cursor: tool ? 'crosshair' : undefined,
        printColorAdjust: 'exact',
        WebkitPrintColorAdjust: 'exact',
      }}
    >
      {showGrid && (
        <div
          data-testid="canvas-grid"
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage: 'radial-gradient(circle, #b9c1cc 0.7px, transparent 1.1px)',
            backgroundSize: `${gridStep(zoom)}px ${gridStep(zoom)}px`,
          }}
        />
      )}
      {bands}
      {band && (
        <div
          data-testid={band.kind === 'create' ? 'create-preview' : 'selection-area'}
          aria-hidden
          className="pointer-events-none absolute z-[3] border border-dashed border-accent bg-accent/10"
          style={{ left: band.left, top: band.top, width: band.width, height: band.height }}
        />
      )}
    </div>
  )

  if (bare) return paper

  return (
    <div className="w-max pb-8 pr-4">
      {variant === 'design' && (
        <div className="sticky top-0 z-20 flex bg-frame">
          <div
            aria-hidden
            className="sticky left-0 z-10 flex h-6 items-center justify-end border-b border-r border-line bg-frame pr-1.5 text-[10px] text-ink-faint"
            style={{ width: GUTTER }}
          >
            {document.units !== null ? `units=${document.units} · ${scale.unitShort}` : 'unid. ?'}
          </div>
          <Ruler length={width / scale.pxPerUnitX} pxPerUnit={scale.pxPerUnitX * zoom} />
        </div>
      )}

      <div className={cn('flex', variant === 'view' && 'pt-4')}>
        <div className="sticky left-0 z-10 flex shrink-0 bg-frame" style={{ width: GUTTER }}>
          <div className="min-w-0 flex-1">
            {document.bands.map((item, index) => (
              <BandStrip
                key={item.id}
                band={item}
                height={sy(heights[index])}
                unit={scale.unitShort}
                selected={item.sourceId !== null && selectedIds.has(item.sourceId)}
                onSelect={onSelect}
              />
            ))}
          </div>
          <div aria-hidden className={cn(variant === 'design' && 'border-r border-line')} style={{ width: V_RULER }}>
            {variant === 'design' &&
              document.bands.map((item, index) => <BandRuler key={item.id} height={heights[index]} pxPerUnit={scale.pxPerUnitY * zoom} />)}
          </div>
        </div>
        {paper}
      </div>
    </div>
  )
}

const NO_SELECTION: ReadonlySet<string> = new Set()

function beyond(dx: number, dy: number): boolean {
  return Math.abs(dx) >= DRAG_THRESHOLD || Math.abs(dy) >= DRAG_THRESHOLD
}

/**
 * Passo da grade do modo Design: 8 px de tela a 100%, o espaçamento dos pontos do Painter na
 * captura de referência. A grade é auxílio de edição, não parte do documento: a cor continua
 * suave. Em zoom pequeno, o passo dobra para os pontos não virarem textura.
 */
function gridStep(zoom: number): number {
  return Math.max(8, Math.round(8 * zoom * (zoom < 0.5 ? 4 : zoom < 0.9 ? 2 : 1)))
}

/** Deslocamento na tela → unidades nativas: primeiro remove o zoom, depois converte o eixo. */
function toNativeDelta(scale: UnitScale, zoom: number, dx: number, dy: number): [number, number] {
  return [fromDisplayX(scale, dx / zoom), fromDisplayY(scale, dy / zoom)]
}

function displayBox(geometry: Geometry): { x: number; y: number; width: number; height: number } {
  return geometry.kind === 'box'
    ? geometry
    : {
        x: Math.min(geometry.x1, geometry.x2),
        y: Math.min(geometry.y1, geometry.y2),
        width: Math.abs(geometry.x2 - geometry.x1),
        height: Math.abs(geometry.y2 - geometry.y1),
      }
}

interface BandAreaProps {
  band: LabBand
  top: number
  /** Em unidades do SRD. */
  height: number
  scale: UnitScale
  zoom: number
  elementsById: ReadonlyMap<string, LabElement>
  selectedIds: ReadonlySet<string>
  primaryId: string | null
  multiple: boolean
  tabStop: string | null
  preview: ReadonlyMap<string, Geometry> | null
  /** Destino de um arraste que muda de banda. */
  dropTarget: boolean
  tool: CreateKind | null
  variant: CanvasVariant
  readOnly: boolean
  /** Cor CSS do fundo da folha, para o rótulo do GroupBox. */
  surface: string
  onPointerDown: (event: ReactPointerEvent, element: LabElement) => void
  onClick: (event: ReactMouseEvent, element: LabElement) => void
  onSelect: (id: string, mode: SelectMode) => void
  onResize: (event: ReactPointerEvent, element: LabElement, handle: Handle) => void
}

/**
 * Elemento que guarda a cor da banda: a própria instrução (`color`) ou, nas bandas de grupo, o
 * `group(...)` (`header.color` e `trailer.color`).
 */
function bandColor(band: LabBand, elementsById: ReadonlyMap<string, LabElement>) {
  const source = band.sourceId ? (elementsById.get(band.sourceId) ?? null) : null
  if (!source || source.category !== 'group') return resolveBandColor(source)
  const prefix = band.id.startsWith('trailer') ? 'trailer' : 'header'
  const attr = findAttr(source.attrs, `${prefix}.color`)
  return resolveBandColor(attr ? { ...source, attrs: [{ ...attr, name: 'color' }] } : null)
}

function BandArea(props: BandAreaProps) {
  const { band, top, height, scale, zoom, elementsById, selectedIds, primaryId, multiple, tabStop, preview, dropTarget, variant } = props
  const elements = band.elementIds.map((id) => elementsById.get(id)).filter((e): e is LabElement => !!e && e.geometry !== null)
  const selected = band.sourceId !== null && selectedIds.has(band.sourceId)
  const scaledHeight = toDisplayY(scale, height) * zoom
  const fill = bandColor(band, elementsById)
  const marks = variant === 'design' || variant === 'view'
  return (
    <div
      data-band={band.id}
      data-band-color={fill.css ?? undefined}
      data-drop-target={dropTarget || undefined}
      className="absolute inset-x-0 overflow-hidden"
      style={{ top, height: scaledHeight, background: fill.css ?? undefined }}
    >
      {dropTarget && (
        <div aria-hidden className="pointer-events-none absolute inset-0 z-[4] bg-accent/10" style={{ boxShadow: `inset 0 0 0 2px ${PAPER.accent}` }}>
          <span className="absolute right-1 top-0.5 rounded bg-white/90 px-1 text-[10px] text-ink">Soltar em {band.label}</span>
        </div>
      )}
      {marks && (
        <div
          aria-hidden
          className={cn('pointer-events-none absolute inset-0 z-[2]', selected && 'bg-accent/[0.07]')}
          style={{
            boxShadow: selected ? `inset 0 0 0 2px ${PAPER.accent}` : undefined,
            borderBottom: selected ? undefined : `1px dashed ${band.id.includes('.') ? '#9b8bb4' : '#7f8a98'}`,
          }}
        />
      )}
      {elements.map((element) => (
        <ControlView
          key={element.id}
          element={element}
          geometry={preview?.get(element.id) ?? element.geometry!}
          scale={scale}
          zoom={zoom}
          selected={selectedIds.has(element.id)}
          primary={element.id === primaryId}
          multiple={multiple}
          tabbable={element.id === tabStop}
          tool={props.tool}
          variant={variant}
          readOnly={props.readOnly}
          surface={fill.css ?? props.surface}
          onPointerDown={props.onPointerDown}
          onClick={props.onClick}
          onSelect={props.onSelect}
          onResize={props.onResize}
        />
      ))}
    </div>
  )
}

interface ControlViewProps {
  element: LabElement
  geometry: Geometry
  scale: UnitScale
  zoom: number
  selected: boolean
  /** Referência da seleção (foco dos comandos). */
  primary: boolean
  multiple: boolean
  tabbable: boolean
  tool: CreateKind | null
  variant: CanvasVariant
  readOnly: boolean
  surface: string
  onPointerDown: (event: ReactPointerEvent, element: LabElement) => void
  onClick: (event: ReactMouseEvent, element: LabElement) => void
  onSelect: (id: string, mode: SelectMode) => void
  onResize: (event: ReactPointerEvent, element: LabElement, handle: Handle) => void
}

/** `visible` literal 0, ou padrão declarado 0 numa expressão: invisível em execução. */
function hiddenAtRuntime(element: LabElement): boolean {
  return staticInteger(element, 'visible').value === 0
}

function ControlView(props: ControlViewProps) {
  const { element, geometry, scale, zoom, selected, primary, multiple, tabbable, tool, variant, readOnly, surface, onPointerDown, onClick, onSelect, onResize } = props
  const bare = variant === 'present' || variant === 'export'
  const box = displayBox(geometry)
  const unrepresented = element.category === 'unrepresented'
  const movable = isMovable(element) && !readOnly
  const hidden = hiddenAtRuntime(element)
  if (hidden && bare) return null
  const label = unrepresented ? `${elementTitle(element)} (não representado)` : elementTitle(element)
  const w = Math.max(toDisplayX(scale, box.width) * zoom, 1)
  const h = Math.max(toDisplayY(scale, box.height) * zoom, 1)
  const look = hasText(element) ? textLook(element, scale) : null
  const padX = Math.max(0, (MIN_HIT - w) / 2)
  const padY = Math.max(0, (MIN_HIT - h) / 2)
  // Em seleção múltipla, só a referência tem alças; os demais ficam com o contorno tracejado.
  const showHandles = selected && primary && movable && geometry.kind === 'box'
  const stroke = strokeWidth(element, scale, zoom)
  const frame = framedOutside(element, look)
  // Mesma espessura do relevo (duas camadas de pixel inteiro), para a moldura não invadir o conteúdo.
  const frameWidth = frame ? frame.width * reliefUnit(zoom) : 0

  return (
    <div
      role={bare ? undefined : 'button'}
      tabIndex={bare ? undefined : tabbable ? 0 : -1}
      aria-label={bare ? undefined : label}
      aria-pressed={bare ? undefined : selected}
      aria-current={primary && multiple ? 'true' : undefined}
      data-element-id={element.id}
      data-primary={primary && selected ? 'true' : undefined}
      data-font-source={look ? look.font.source : undefined}
      data-hidden-runtime={hidden || undefined}
      title={bare ? undefined : primary && multiple ? `${label} (referência da seleção)` : label}
      onClick={(event) => onClick(event, element)}
      onPointerDown={(event) => onPointerDown(event, element)}
      onKeyDown={(event) => {
        if (bare) return
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(element.id, selectModeOf(event))
        }
      }}
      className={cn(
        'group absolute flex select-none overflow-visible outline-none',
        bare ? 'cursor-default' : tool ? 'cursor-crosshair' : movable ? 'cursor-move' : 'cursor-pointer',
        hidden && 'opacity-50',
        selected && 'z-[1]',
      )}
      style={{ left: toDisplayX(scale, box.x) * zoom - padX, top: toDisplayY(scale, box.y) * zoom - padY, width: w + padX * 2, height: h + padY * 2, padding: `${padY}px ${padX}px` }}
    >
      {geometry.kind === 'line' ? (
        <LineShape element={element} geometry={geometry} box={box} scale={scale} zoom={zoom} stroke={stroke} selected={selected && !bare} offset={{ x: padX, y: padY }} />
      ) : (
        <>
          {frame && (
            <span
              aria-hidden
              data-border-frame={frame.kind}
              className="pointer-events-none absolute"
              style={{ left: padX - frameWidth, top: padY - frameWidth, width: w + frameWidth * 2, height: h + frameWidth * 2, boxShadow: reliefShadow(frame.kind, zoom) }}
            />
          )}
          <span
            className="relative flex h-full w-full overflow-hidden"
            data-shape={isShape(element) ? element.control! : undefined}
            style={controlStyle(element, look, zoom, stroke, cornerRadius(element, scale, zoom))}
          >
            <ControlContent element={element} look={look} zoom={zoom} surface={surface} height={h} />
          </span>
        </>
      )}
      {!bare && (
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-0',
            selected && multiple && !primary
              ? 'bg-accent/10 outline-dashed outline-1 outline-offset-1 outline-[rgb(var(--accent))]'
              : selected
                ? multiple
                  ? 'bg-accent/15 [box-shadow:0_0_0_2px_rgb(var(--accent)),0_0_0_3px_#fff]'
                  : 'bg-accent/10 [box-shadow:0_0_0_1.5px_rgb(var(--accent)),0_0_0_2.5px_#fff]'
                : 'group-hover:[box-shadow:0_0_0_1px_rgb(var(--accent)),0_0_0_2px_#fff]',
            'group-focus-visible:[box-shadow:0_0_0_2px_#fff,0_0_0_4px_rgb(var(--accent))]',
          )}
        />
      )}
      {showHandles &&
        HANDLES.map((handle) => (
          <span
            key={handle.id}
            data-testid="selection-handle"
            data-handle={handle.id}
            aria-hidden
            onPointerDown={(event) => onResize(event, element, handle.id)}
            className={cn('absolute z-[2] size-[7px] border border-accent', multiple ? 'bg-accent' : 'bg-white')}
            style={{ left: `${handle.left}%`, top: `${handle.top}%`, transform: 'translate(-50%, -50%)', cursor: handle.cursor }}
          />
        ))}
    </div>
  )
}

/**
 * Linha desenhada dentro da própria caixa, na ordem do arquivo: um controle declarado depois
 * cobre a linha, e uma linha declarada depois cobre o controle, como na ordem de desenho do SRD.
 */
function LineShape(props: {
  element: LabElement
  geometry: Extract<Geometry, { kind: 'line' }>
  box: { x: number; y: number; width: number; height: number }
  scale: UnitScale
  zoom: number
  stroke: number
  selected: boolean
  /** Folga da área de clique em volta da caixa (o contêiner começa antes da caixa real). */
  offset: { x: number; y: number }
}) {
  const { element, geometry, box, scale, zoom, stroke, selected, offset } = props
  const look = shapeLook(element)
  const sx = (value: number) => toDisplayX(scale, value - box.x) * zoom
  const sy = (value: number) => toDisplayY(scale, value - box.y) * zoom
  return (
    <svg aria-hidden className="pointer-events-none absolute overflow-visible" style={{ left: offset.x, top: offset.y }} width={Math.max(toDisplayX(scale, box.width) * zoom, 1)} height={Math.max(toDisplayY(scale, box.height) * zoom, 1)}>
      <line
        data-shape-line={element.id}
        x1={sx(geometry.x1)}
        y1={sy(geometry.y1)}
        x2={sx(geometry.x2)}
        y2={sy(geometry.y2)}
        stroke={selected ? PAPER.accent : (look.stroke ?? PAPER.ink)}
        strokeWidth={selected ? Math.max(stroke, 2) : stroke}
        strokeDasharray={svgDashArray(look.dash, stroke)}
        strokeOpacity={look.dash === 'none' && !selected ? 0 : undefined}
      />
    </svg>
  )
}

/**
 * Espessura do traço na tela: `pen.width` convertido e com zoom. Sem valor literal, 1 pixel de
 * tela. Nunca abaixo de 1 pixel de tela, para o traço não sumir.
 */
function strokeWidth(element: LabElement, scale: UnitScale, zoom: number): number {
  const pen = integerAttr(element.attrs, 'pen.width')
  if (pen.status !== 'ok' || pen.value <= 0) return 1
  return Math.max(1, toDisplayStroke(scale, pen.value) * zoom)
}

/** Altura de linha relativa à fonte (arredondada para pixel inteiro ao desenhar). */
const LINE_HEIGHT = 1.15
const JUSTIFY: Record<TextLook['align'], CSSProperties['justifyContent']> = { left: 'flex-start', right: 'flex-end', center: 'center', justify: 'flex-start' }
/** Ponto de rotação de `font.escapement` pelo alinhamento (Users Guide, "Font.Escapement"). */
const ROTATION_ORIGIN: Record<TextLook['align'], string> = { left: 'left bottom', right: 'right top', center: 'center', justify: 'left bottom' }

/** Fonte, cor do texto e alinhamento, das camadas centrais. */
function textStyle(look: TextLook, zoom: number, element: LabElement): CSSProperties {
  const decorations = [look.underline && 'underline', look.strikethrough && 'line-through'].filter(Boolean)
  return {
    fontSize: look.font.px * zoom,
    fontFamily: look.face.stack,
    fontWeight: look.weight ?? undefined,
    fontStyle: look.italic ? 'italic' : undefined,
    textDecorationLine: decorations.length > 0 ? decorations.join(' ') : undefined,
    color: resolveTextColor(element).css ?? REFERENCE_COLORS.ink,
    // O Painter desenha a primeira linha no topo da caixa (linha de base a 12 px em 10 pt, medido).
    alignItems: 'flex-start',
    justifyContent: JUSTIFY[look.align],
    textAlign: look.align,
    // Altura de linha em pixel inteiro, como a altura de célula do GDI: a linha de base cai no
    // mesmo pixel do Painter (12 px em 10 pt); com valor fracionário, o navegador a arredonda para cima.
    lineHeight: `${Math.round(look.font.px * zoom * LINE_HEIGHT)}px`,
  }
}

/**
 * Aparência por tipo, a partir dos atributos: fundo (`background.mode` e `background.color`),
 * borda (`border`), traço e preenchimento das formas. Nenhuma cor é decidida aqui: vêm de
 * `rendering/colors.ts`.
 */
function controlStyle(element: LabElement, look: TextLook | null, zoom: number, stroke: number, corner: string | null): CSSProperties {
  if (element.category === 'unrepresented') {
    return { ...(look ? textStyle(look, zoom, element) : {}), alignItems: 'center', justifyContent: 'center', border: '1px dashed #b7791f', background: 'rgb(183 121 31 / 0.08)', color: '#92600e' }
  }
  const shape = shapeLook(element)
  const penStyle = cssBorderStyle(shape.dash)
  const pen = penStyle === 'none' ? '0 none' : `${stroke}px ${penStyle} ${shape.stroke ?? PAPER.ink}`
  const fill = cssFill(shape.fill)
  switch (element.control) {
    case 'rectangle':
      return { border: pen, background: fill }
    case 'roundrectangle':
      return { border: pen, background: fill, borderRadius: corner ?? 6 }
    case 'ellipse':
      return { border: pen, background: fill, borderRadius: '50%' }
    case 'bitmap':
      return { ...(look ? textStyle(look, zoom, element) : {}), alignItems: 'center', justifyContent: 'center', border: `1px dotted ${PAPER.faint}`, color: PAPER.faint, background: 'rgb(107 114 128 / 0.06)' }
    default: {
      if (!look) return {}
      const background = resolveBackground(element)
      const kind = borderKind(element)
      // Bordas 3D de Text, Column e Compute ficam fora da caixa (moldura em `ControlView`).
      const inside = element.control === 'button' || !framedOutside(element, look) ? borderCss(kind, REFERENCE_COLORS.ink) : {}
      const base = { ...textStyle(look, zoom, element), ...inside, paddingInline: 1 }
      if (element.control === 'column') {
        // O Painter mostra o nome da Column sempre à esquerda; o `alignment` vale para os dados.
        return { ...base, justifyContent: 'flex-start', textAlign: 'left', background: background.css ?? undefined }
      }
      if (element.control === 'button') {
        // Botão: face e relevo do Windows quando o SRD não traz fundo traduzível (perfil de referência).
        return { ...base, alignItems: 'center', justifyContent: 'center', textAlign: 'center', background: background.css ?? REFERENCE_COLORS.buttonFace, boxShadow: borderCss(kind === 'none' ? 'raised' : kind, REFERENCE_COLORS.ink).boxShadow }
      }
      if (element.control === 'groupbox') {
        return { ...base, alignItems: 'flex-start', background: background.css ?? undefined, boxShadow: undefined, borderBottom: undefined, overflow: 'visible' }
      }
      return { ...base, background: background.css ?? undefined }
    }
  }
}

/**
 * Raio dos cantos do RoundRectangle: `ellipsewidth` e `ellipseheight` convertidos como medidas
 * nativas de cada eixo (aproximação: o PowerBuilder pode desenhar o arco de outra forma).
 */
function cornerRadius(element: LabElement, scale: UnitScale, zoom: number): string | null {
  if (element.control !== 'roundrectangle') return null
  const width = integerAttr(element.attrs, 'ellipsewidth')
  const height = integerAttr(element.attrs, 'ellipseheight')
  if (width.status !== 'ok' || height.status !== 'ok') return null
  return `${Math.max(0, toDisplayX(scale, width.value) * zoom)}px / ${Math.max(0, toDisplayY(scale, height.value) * zoom)}px`
}

/** Moldura 3D desenhada fora da caixa: Text, Column e Compute com borda 5 ou 6. */
function framedOutside(element: LabElement, look: TextLook | null) {
  if (!look || element.category === 'unrepresented') return null
  if (element.control !== 'text' && element.control !== 'column' && element.control !== 'compute') return null
  return outsideFrame(borderKind(element))
}

function isShape(element: LabElement): boolean {
  return ['line', 'rectangle', 'roundrectangle', 'ellipse'].includes(element.control ?? '')
}

/** Formas geométricas não mostram texto: o tamanho da fonte não se aplica a elas. */
function hasText(element: LabElement): boolean {
  return !['line', 'rectangle', 'roundrectangle', 'ellipse'].includes(element.control ?? '')
}

/** Texto do controle como o Painter mostra: legenda do Text, nome da Column, expressão do Compute. */
function ControlContent({ element, look, zoom, surface, height }: { element: LabElement; look: TextLook | null; zoom: number; surface: string; height: number }) {
  if (element.category === 'unrepresented') return <span className="truncate px-1">{element.keyword} · não representado</span>
  // Caixa que só comporta uma linha: o texto é cortado na borda em vez de quebrar. A métrica do
  // navegador pode sair 1 ou 2 px mais larga que a do GDI; quebrar esconderia palavras inteiras
  // que o Painter mostra.
  const singleLine = look !== null && height < look.font.px * zoom * LINE_HEIGHT * 2
  switch (element.control) {
    case 'line':
    case 'rectangle':
    case 'roundrectangle':
    case 'ellipse':
      return null
    case 'bitmap':
      return <span className="truncate px-1">imagem{element.caption ? `: ${element.caption}` : ''}</span>
    case 'groupbox': {
      // Linha no meio da primeira linha de texto, em pixel inteiro (sem borrar o traço).
      const half = look ? Math.floor((look.font.px * zoom) / 2) : 6
      const kind = borderKind(element)
      // Borda 2 (caixa): retângulo de 1 px na cor do texto da janela, como medido no Painter.
      // Demais bordas: moldura aproximada (sem referência medida).
      const box = kind === 'box' || kind === 'resize'
      return (
        <>
          <span
            aria-hidden
            data-groupbox-frame={box ? 'box' : 'approximate'}
            className={cn('pointer-events-none absolute inset-x-0 bottom-0', !box && 'rounded-[2px]')}
            style={{ top: half, boxShadow: `inset 0 0 0 ${reliefUnit(zoom)}px ${box ? REFERENCE_COLORS.ink : REFERENCE_COLORS.shadow}` }}
          />
          <span className="relative whitespace-pre" style={{ marginLeft: 8 * zoom, paddingInline: 1 * zoom, background: surface }}>
            {element.caption ?? element.name ?? ''}
          </span>
        </>
      )
    }
    case 'compute':
      return (
        <TextRun look={look} nowrap={singleLine}>
          {element.caption ? `=${element.caption}` : '=?'}
        </TextRun>
      )
    case 'column':
      return <ColumnFace element={element} look={look} zoom={zoom} />
    default:
      return (
        <TextRun look={look} nowrap={singleLine}>
          {element.caption ?? element.name ?? ''}
        </TextRun>
      )
  }
}

/** Distância do quadrado da caixa de seleção ao texto, medida no Painter. */
const CHECK_GAP = 6

/** Botão de seta da lista suspensa, medido no Painter: 16 px, relevo elevado, triângulo de 9 × 5 px. */
const ARROW_BUTTON = 16

/**
 * Face da Column pelo estilo de edição declarado (`rendering/edit-style.ts`): nome do campo, seta
 * de lista, caixa de seleção ou botões de opção. Aparência estática: nada é executado.
 */
function ColumnFace({ element, look, zoom }: { element: LabElement; look: TextLook | null; zoom: number }) {
  const style = editStyle(element)
  const name = element.caption ?? element.name ?? ''
  if (style.checkbox) return <CheckBoxFace look={look} zoom={zoom} checkbox={style.checkbox} />
  if (style.radio) return <RadioFace look={look} zoom={zoom} radio={style.radio} fallback={name} />
  return (
    <>
      <span className="flex min-w-0 flex-1 items-start" data-edit-style={style.kind} style={{ paddingRight: style.dropdownArrow ? ARROW_BUTTON * zoom : undefined, justifyContent: 'flex-start' }}>
        <TextRun look={look} nowrap>
          {name}
        </TextRun>
      </span>
      {style.dropdownArrow && (
        <span
          aria-hidden
          data-dropdown-arrow
          className="absolute inset-y-0 right-0 flex items-center justify-center"
          style={{ width: ARROW_BUTTON * zoom, background: REFERENCE_COLORS.buttonFace, boxShadow: reliefShadow('raised', zoom) }}
        >
          <svg width={9 * zoom} height={5 * zoom} viewBox="0 0 9 5" className="block">
            <polygon points="0,0 9,0 4.5,5" fill={REFERENCE_COLORS.ink} />
          </svg>
        </span>
      )}
    </>
  )
}

/** Quadrado de 13 px da caixa de seleção (desmarcado), rebaixado com `threed=yes`. */
function CheckSquare({ zoom, threeD, round }: { zoom: number; threeD: boolean; round?: boolean }) {
  const size = (round ? 12 : 13) * zoom
  return (
    <span
      aria-hidden
      data-check-square={round ? 'radio' : 'checkbox'}
      className="block shrink-0"
      style={{
        width: size,
        height: size,
        background: REFERENCE_COLORS.paper,
        borderRadius: round ? '50%' : undefined,
        boxShadow: threeD ? reliefShadow('lowered', zoom) : `inset 0 0 0 ${reliefUnit(zoom)}px ${REFERENCE_COLORS.ink}`,
      }}
    />
  )
}

function CheckBoxFace({ look, zoom, checkbox }: { look: TextLook | null; zoom: number; checkbox: CheckBoxLook }) {
  return (
    <span data-edit-style="checkbox" className={cn('flex min-w-0 flex-1 items-start', checkbox.leftText && 'flex-row-reverse justify-end')} style={{ gap: CHECK_GAP * zoom }}>
      <CheckSquare zoom={zoom} threeD={checkbox.threeD} />
      {checkbox.text !== null && (
        <TextRun look={look} nowrap>
          {checkbox.text}
        </TextRun>
      )}
    </span>
  )
}

function RadioFace({ look, zoom, radio, fallback }: { look: TextLook | null; zoom: number; radio: RadioLook; fallback: string }) {
  const options = radio.options.length > 0 ? radio.options : [fallback]
  return (
    <span data-edit-style="radiobuttons" className="grid min-w-0 flex-1 content-start" style={{ gridTemplateColumns: `repeat(${radio.columns}, minmax(0, 1fr))` }}>
      {options.map((option, index) => (
        <span key={index} className={cn('flex min-w-0 items-start', radio.leftText && 'flex-row-reverse justify-end')} style={{ gap: CHECK_GAP * zoom }}>
          <CheckSquare zoom={zoom} threeD={radio.threeD} round />
          <TextRun look={look} nowrap>
            {option}
          </TextRun>
        </span>
      ))}
    </span>
  )
}

/**
 * Texto recortado na caixa do controle, sem reticências (o PowerBuilder corta). Quebras do SRD
 * (`~r~n`) são mantidas e linhas longas quebram por palavra quando a altura comporta. `nowrap`:
 * uma linha só, cortada (nome de Column e legendas de opção, como o Painter mostra).
 */
function TextRun({ look, children, nowrap }: { look: TextLook | null; children: React.ReactNode; nowrap?: boolean }) {
  const rotation = look?.rotation ?? 0
  return (
    <span
      className={cn('block max-h-full min-w-0 overflow-hidden', nowrap ? 'whitespace-pre' : 'whitespace-pre-wrap break-words')}
      style={{
        width: look?.align === 'justify' ? '100%' : undefined,
        transform: rotation ? `rotate(${-rotation}deg)` : undefined,
        transformOrigin: rotation && look ? ROTATION_ORIGIN[look.align] : undefined,
      }}
    >
      {children}
    </span>
  )
}

interface BandStripProps {
  band: LabBand
  /** Altura na tela, já convertida e com zoom. */
  height: number
  /** Abreviação da unidade do DataWindow, para a dica. */
  unit: string
  selected: boolean
  onSelect: (id: string, mode: SelectMode) => void
}

function BandStrip({ band, height, unit, selected, onSelect }: BandStripProps) {
  const group = band.id.includes('.')
  return (
    <button
      type="button"
      data-element-id={band.sourceId ?? undefined}
      title={`${band.label} · ${band.height !== null ? `altura ${band.height} ${unit}` : 'altura não informada'}`}
      aria-label={`Banda ${band.label}`}
      aria-pressed={selected}
      disabled={band.sourceId === null}
      onClick={(event) => {
        event.stopPropagation()
        if (band.sourceId) onSelect(band.sourceId, selectModeOf(event))
      }}
      className={cn(
        'focus-ring-inset relative flex w-full cursor-default items-end overflow-hidden border-b border-line-strong pb-1 pl-2.5 pr-1.5 text-left text-[11px] leading-none transition-colors',
        selected ? 'bg-accent/15 font-medium text-ink' : 'bg-raised text-ink-muted hover:text-ink',
      )}
      style={{ height, width: BAND_STRIP }}
    >
      <span
        aria-hidden
        className={cn('absolute inset-y-0 left-0 w-[3px]', selected ? 'bg-accent' : group ? 'bg-[#9b8bb4]' : 'bg-line-strong')}
      />
      {height >= 12 && (
        <span className="flex min-w-0 items-center gap-1">
          <span aria-hidden className="text-[9px] text-ink-faint">▲</span>
          <span className="truncate">{band.label}</span>
        </span>
      )}
    </button>
  )
}

/**
 * Recomeça em 0 em cada banda, como o Y dos controles. Marcas em unidades do SRD; `pxPerUnit` é
 * pixels de tela por unidade (conversão do eixo vezes zoom).
 */
function BandRuler({ height, pxPerUnit }: { height: number; pxPerUnit: number }) {
  const minor = tickStep(pxPerUnit)
  const label = minor * 5
  const ticks = Array.from({ length: Math.floor(height / minor) + 1 }, (_, index) => index * minor)
  return (
    <svg data-testid="band-ruler" width={V_RULER} height={height * pxPerUnit} className="block border-b border-line-strong">
      {ticks.map((tick) => {
        const y = Math.round(tick * pxPerUnit) + 0.5
        const size = tick % label === 0 ? 6 : 3
        return (
          <g key={tick}>
            <line x1={V_RULER - size} x2={V_RULER} y1={y} y2={y} className="stroke-line-strong" />
            {tick > 0 && tick % label === 0 && (height - tick) * pxPerUnit > 8 && (
              <text
                x={V_RULER - 8}
                y={y}
                textAnchor="middle"
                dominantBaseline="middle"
                transform={`rotate(-90 ${V_RULER - 8} ${y})`}
                className="fill-ink-faint text-[9px] tabular-nums"
              >
                {tick}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

/** Marcas a cada ~10 px de tela, em números redondos de unidades do SRD. */
function tickStep(pxPerUnit: number): number {
  const target = 10 / pxPerUnit
  for (const step of [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]) if (step >= target) return step
  return 2000
}

/** `length` em unidades do SRD; `pxPerUnit` em pixels de tela por unidade. */
function Ruler({ length, pxPerUnit }: { length: number; pxPerUnit: number }) {
  const minor = tickStep(pxPerUnit)
  const label = minor * 10
  const ticks = Array.from({ length: Math.floor(length / minor) + 1 }, (_, index) => index * minor)
  return (
    <svg aria-hidden width={length * pxPerUnit} height={24} className="block shrink-0 overflow-visible border-b border-line">
      {ticks.map((tick) => {
        const x = Math.round(tick * pxPerUnit) + 0.5
        const size = tick % label === 0 ? 8 : tick % (minor * 5) === 0 ? 6 : 3
        return (
          <g key={tick}>
            <line x1={x} x2={x} y1={24 - size} y2={24} className="stroke-line-strong" />
            {tick % label === 0 && (
              <text x={x} y={12} textAnchor={tick === 0 ? 'start' : 'middle'} className="fill-ink-faint text-[10px] tabular-nums">
                {tick}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}
