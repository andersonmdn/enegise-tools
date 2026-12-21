import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { cn } from '@/lib/utils'
import { elementTitle } from '../model/labels'
import type { Geometry, LabBand, LabDocument, LabElement } from '../model/types'
import { findAttr, integerAttr } from '../model/values'
import { GUTTER } from './zoom'

/**
 * Área de desenho no layout do protótipo: régua horizontal, faixa de bandas com régua vertical
 * e a folha. Coordenadas do SRD tomadas como pixels a 100%, sem conversão de unidades (V-03),
 * cores (V-04) nem fontes fiéis: o desenho é aproximado.
 *
 * Mover e redimensionar com o mouse só mostra uma prévia durante o gesto; ao soltar, a nova
 * geometria vai para o mesmo caminho de edição do painel de propriedades (`onGeometry`).
 */

const V_RULER = 18
const BAND_STRIP = GUTTER - V_RULER
/** Movimento mínimo, em pixels de tela, para um clique virar arraste. */
const DRAG_THRESHOLD = 3
/** Linha fina seria quase impossível de clicar. */
const MIN_HIT = 6
/** Cores literais: pertencem ao documento, e a folha é igual nos dois temas. */
const PAPER = { ink: '#1f2937', faint: '#6b7280', edge: '#9aa4b1', face: '#eef1f4', accent: 'rgb(var(--accent))' }

const NEXT_KEYS: Record<string, 1 | -1> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }

type Handle = 'nw' | 'n' | 'ne' | 'w' | 'e' | 'sw' | 's' | 'se'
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
  width: number
  zoom: number
  showGrid: boolean
  selectedId: string | null
  onSelect: (id: string) => void
  onNavigate: (direction: 1 | -1) => void
  /** Nova geometria do controle, em unidades do SRD. */
  onGeometry: (id: string, geometry: Geometry, label: string) => void
}

interface Gesture {
  readonly id: string
  readonly mode: 'move' | Handle
  readonly startX: number
  readonly startY: number
  readonly base: Geometry
  readonly bandHeight: number
  active: boolean
}

export function DesignCanvas(props: DesignCanvasProps) {
  const { document, elementsById, width, zoom, showGrid, selectedId, onSelect, onNavigate, onGeometry } = props
  const paperRef = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<{ id: string; geometry: Geometry } | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const heights = document.bands.map((band) => bandHeight(band, elementsById))
  const total = heights.reduce((sum, height) => sum + height, 0)
  // Só um controle na ordem do Tab; as setas percorrem os demais.
  const firstDrawn = document.bands.flatMap((band) => band.elementIds).find((id) => elementsById.get(id)?.geometry)
  const tabStop = selectedId && elementsById.get(selectedId)?.geometry ? selectedId : (firstDrawn ?? null)

  // Com o teclado já na folha, o foco acompanha a seleção.
  useEffect(() => {
    const paper = paperRef.current
    if (!selectedId || !paper?.contains(globalThis.document.activeElement)) return
    paper.querySelector<HTMLElement>(`[data-element-id="${selectedId}"]`)?.focus({ preventScroll: true })
  }, [selectedId])

  function startGesture(event: ReactPointerEvent, element: LabElement, mode: Gesture['mode'], band: number) {
    if (event.button !== 0 || !element.geometry || !isMovable(element)) return
    event.stopPropagation()
    gesture.current = { id: element.id, mode, startX: event.clientX, startY: event.clientY, base: element.geometry, bandHeight: band, active: false }

    const move = (moveEvent: PointerEvent) => {
      const current = gesture.current
      if (!current) return
      const dx = moveEvent.clientX - current.startX
      const dy = moveEvent.clientY - current.startY
      if (!current.active && Math.abs(dx) < DRAG_THRESHOLD && Math.abs(dy) < DRAG_THRESHOLD) return
      current.active = true
      setPreview({ id: current.id, geometry: transform(current, Math.round(dx / zoom), Math.round(dy / zoom)) })
    }
    const end = (endEvent: PointerEvent) => {
      globalThis.removeEventListener('pointermove', move)
      globalThis.removeEventListener('pointerup', end)
      globalThis.removeEventListener('pointercancel', end)
      const current = gesture.current
      gesture.current = null
      setPreview(null)
      if (!current?.active || endEvent.type === 'pointercancel') return
      // O clique que encerra o arraste não deve chegar ao fundo do desenho e desfazer a seleção.
      const swallow = (click: MouseEvent) => click.stopPropagation()
      globalThis.addEventListener('click', swallow, { capture: true, once: true })
      setTimeout(() => globalThis.removeEventListener('click', swallow, { capture: true }), 0)
      const next = transform(current, Math.round((endEvent.clientX - current.startX) / zoom), Math.round((endEvent.clientY - current.startY) / zoom))
      if (!sameGeometry(next, current.base)) onGeometry(current.id, next, current.mode === 'move' ? 'Mover' : 'Redimensionar')
    }
    globalThis.addEventListener('pointermove', move)
    globalThis.addEventListener('pointerup', end)
    globalThis.addEventListener('pointercancel', end)
  }

  if (document.bands.length === 0) {
    return <p className="p-4 text-ink-muted">Nenhuma banda declarada: não há área para desenhar.</p>
  }

  // Topo de cada banda na folha, em unidades do SRD.
  const tops = heights.map((_, index) => heights.slice(0, index).reduce((sum, height) => sum + height, 0))
  return (
    <div className="w-max pb-8 pr-4">
      <div className="sticky top-0 z-20 flex bg-frame">
        <div
          aria-hidden
          className="sticky left-0 z-10 flex h-6 items-center justify-end border-b border-r border-line bg-frame pr-1.5 text-[10px] text-ink-faint"
          style={{ width: GUTTER }}
        >
          {document.units !== null ? `units=${document.units}` : 'unid.'}
        </div>
        <Ruler width={width} zoom={zoom} />
      </div>

      <div className="flex">
        <div className="sticky left-0 z-10 flex shrink-0 bg-frame" style={{ width: GUTTER }}>
          <div className="min-w-0 flex-1">
            {document.bands.map((band, index) => (
              <BandStrip
                key={band.id}
                band={band}
                height={heights[index] * zoom}
                selected={band.sourceId !== null && band.sourceId === selectedId}
                onSelect={onSelect}
              />
            ))}
          </div>
          <div aria-hidden className="border-r border-line" style={{ width: V_RULER }}>
            {document.bands.map((band, index) => (
              <BandRuler key={band.id} height={heights[index]} zoom={zoom} />
            ))}
          </div>
        </div>

        <div
          ref={paperRef}
          onKeyDown={(event: KeyboardEvent) => {
            const direction = NEXT_KEYS[event.key]
            if (!direction || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
            event.preventDefault()
            onNavigate(direction)
          }}
          className="relative shrink-0 bg-white shadow-[0_1px_4px_rgb(0_0_0/0.28)]"
          style={{ width: width * zoom, height: total * zoom, colorScheme: 'light', color: PAPER.ink }}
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
          {document.bands.map((band, index) => {
            return (
              <BandArea
                key={band.id}
                band={band}
                top={tops[index] * zoom}
                height={heights[index]}
                zoom={zoom}
                elementsById={elementsById}
                selectedId={selectedId}
                tabStop={tabStop}
                preview={preview}
                onSelect={onSelect}
                onStart={startGesture}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}

function gridStep(zoom: number): number {
  return Math.max(8, Math.round(10 * zoom * (zoom < 0.5 ? 4 : zoom < 0.9 ? 2 : 1)))
}

/** Sem altura no SRD, a banda vai até o controle mais baixo; o diagnóstico avisa. */
function bandHeight(band: LabBand, elementsById: ReadonlyMap<string, LabElement>): number {
  if (band.height !== null) return band.height
  const drawn = band.elementIds.map((id) => elementsById.get(id)?.geometry).filter((g): g is Geometry => !!g)
  return Math.max(0, ...drawn.map(bottomOf))
}

function bottomOf(geometry: Geometry): number {
  return geometry.kind === 'box' ? geometry.y + geometry.height : Math.max(geometry.y1, geometry.y2)
}

/** Controles com geometria literal podem ser movidos; tipos sem representação, não. */
function isMovable(element: LabElement): boolean {
  return element.category === 'control' && element.geometry !== null
}

function transform(gesture: Gesture, dx: number, dy: number): Geometry {
  const base = gesture.base
  if (base.kind === 'line') {
    return { kind: 'line', x1: base.x1 + dx, y1: base.y1 + dy, x2: base.x2 + dx, y2: base.y2 + dy }
  }
  if (gesture.mode === 'move') {
    // Limita à banda só durante o gesto, para o controle não sumir da vista; o painel aceita qualquer inteiro.
    const x = Math.max(0, base.x + dx)
    const y = Math.min(Math.max(0, base.y + dy), Math.max(0, gesture.bandHeight - 1))
    return { ...base, x: base.x < 0 ? base.x + dx : x, y: base.y < 0 ? base.y + dy : y }
  }
  let { x, y, width, height } = base
  const mode = gesture.mode
  if (mode.includes('e')) width = Math.max(1, base.width + dx)
  if (mode.includes('s')) height = Math.max(1, base.height + dy)
  if (mode.includes('w')) {
    width = Math.max(1, base.width - dx)
    x = base.x + base.width - width
  }
  if (mode.startsWith('n')) {
    height = Math.max(1, base.height - dy)
    y = base.y + base.height - height
  }
  return { kind: 'box', x, y, width, height }
}

function sameGeometry(a: Geometry, b: Geometry): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

interface BandAreaProps {
  band: LabBand
  top: number
  height: number
  zoom: number
  elementsById: ReadonlyMap<string, LabElement>
  selectedId: string | null
  tabStop: string | null
  preview: { id: string; geometry: Geometry } | null
  onSelect: (id: string) => void
  onStart: (event: ReactPointerEvent, element: LabElement, mode: Gesture['mode'], bandHeight: number) => void
}

function BandArea({ band, top, height, zoom, elementsById, selectedId, tabStop, preview, onSelect, onStart }: BandAreaProps) {
  const elements = band.elementIds.map((id) => elementsById.get(id)).filter((e): e is LabElement => !!e && e.geometry !== null)
  const selected = band.sourceId !== null && band.sourceId === selectedId
  const scaledHeight = height * zoom
  return (
    <div data-band={band.id} className="absolute inset-x-0 overflow-hidden" style={{ top, height: scaledHeight }}>
      <div
        aria-hidden
        className={cn('pointer-events-none absolute inset-0', selected && 'bg-accent/[0.07]')}
        style={{
          boxShadow: selected ? `inset 0 0 0 2px ${PAPER.accent}` : undefined,
          borderBottom: selected ? undefined : `1px dashed ${band.id.includes('.') ? '#9b8bb4' : '#7f8a98'}`,
        }}
      />
      <svg aria-hidden className="pointer-events-none absolute inset-0 overflow-visible" width="100%" height={scaledHeight}>
        {elements.map((element) => {
          const geometry = preview?.id === element.id ? preview.geometry : element.geometry!
          if (geometry.kind !== 'line') return null
          const isSelected = element.id === selectedId
          return (
            <line
              key={element.id}
              x1={geometry.x1 * zoom}
              y1={geometry.y1 * zoom}
              x2={geometry.x2 * zoom}
              y2={geometry.y2 * zoom}
              stroke={isSelected ? PAPER.accent : PAPER.ink}
              strokeWidth={isSelected ? 2 : 1}
            />
          )
        })}
      </svg>
      {elements.map((element) => (
        <ControlView
          key={element.id}
          element={element}
          geometry={preview?.id === element.id ? preview.geometry : element.geometry!}
          zoom={zoom}
          selected={element.id === selectedId}
          tabbable={element.id === tabStop}
          onSelect={onSelect}
          onStart={(event, mode) => onStart(event, element, mode, height)}
        />
      ))}
    </div>
  )
}

interface ControlViewProps {
  element: LabElement
  geometry: Geometry
  zoom: number
  selected: boolean
  tabbable: boolean
  onSelect: (id: string) => void
  onStart: (event: ReactPointerEvent, mode: Gesture['mode']) => void
}

function ControlView({ element, geometry, zoom, selected, tabbable, onSelect, onStart }: ControlViewProps) {
  const box =
    geometry.kind === 'box'
      ? geometry
      : {
          x: Math.min(geometry.x1, geometry.x2),
          y: Math.min(geometry.y1, geometry.y2),
          width: Math.abs(geometry.x2 - geometry.x1),
          height: Math.abs(geometry.y2 - geometry.y1),
        }
  const unrepresented = element.category === 'unrepresented'
  const movable = isMovable(element)
  const hiddenAtRuntime = findAttr(element.attrs, 'visible')?.value === '0'
  const label = unrepresented ? `${elementTitle(element)} (não representado)` : elementTitle(element)
  const w = Math.max(box.width * zoom, 1)
  const h = Math.max(box.height * zoom, 1)
  const padX = Math.max(0, (MIN_HIT - w) / 2)
  const padY = Math.max(0, (MIN_HIT - h) / 2)

  return (
    <div
      role="button"
      tabIndex={tabbable ? 0 : -1}
      aria-label={label}
      aria-pressed={selected}
      data-element-id={element.id}
      title={label}
      onClick={(event) => {
        event.stopPropagation()
        onSelect(element.id)
      }}
      onPointerDown={(event) => {
        onSelect(element.id)
        onStart(event, 'move')
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect(element.id)
        }
      }}
      className={cn(
        'group absolute flex select-none overflow-visible whitespace-nowrap leading-tight outline-none',
        movable ? 'cursor-move' : 'cursor-default',
        hiddenAtRuntime && 'opacity-50',
        selected && 'z-[1]',
      )}
      style={{ left: box.x * zoom - padX, top: box.y * zoom - padY, width: w + padX * 2, height: h + padY * 2, padding: `${padY}px ${padX}px` }}
    >
      <span className="relative flex h-full w-full overflow-hidden" style={shapeStyle(element, zoom)}>
        <ControlContent element={element} />
      </span>
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-0',
          selected
            ? 'bg-accent/10 [box-shadow:0_0_0_1.5px_rgb(var(--accent)),0_0_0_2.5px_#fff]'
            : 'group-hover:[box-shadow:0_0_0_1px_rgb(var(--accent)),0_0_0_2px_#fff]',
          'group-focus-visible:[box-shadow:0_0_0_2px_#fff,0_0_0_4px_rgb(var(--accent))]',
        )}
      />
      {selected && movable && geometry.kind === 'box' &&
        HANDLES.map((handle) => (
          <span
            key={handle.id}
            data-testid="selection-handle"
            data-handle={handle.id}
            aria-hidden
            onPointerDown={(event) => onStart(event, handle.id)}
            className="absolute z-[2] size-[7px] border border-accent bg-white"
            style={{ left: `${handle.left}%`, top: `${handle.top}%`, transform: 'translate(-50%, -50%)', cursor: handle.cursor }}
          />
        ))}
    </div>
  )
}

/** Aparência aproximada por tipo. Fonte: só o nome e o peso 700 ou mais como negrito. */
function shapeStyle(element: LabElement, zoom: number): CSSProperties {
  const face = findAttr(element.attrs, 'font.face')
  const weight = integerAttr(element.attrs, 'font.weight')
  const font: CSSProperties = {
    fontSize: Math.max(11 * zoom, 6),
    fontFamily: face && face.reading === 'text' ? `"${face.value.replace(/["\\;]/g, '')}", Arial, sans-serif` : undefined,
    fontWeight: weight.status === 'ok' && weight.value >= 700 ? 700 : undefined,
    alignItems: 'center',
  }
  const edge = `1px solid ${PAPER.edge}`
  if (element.category === 'unrepresented') {
    return { ...font, justifyContent: 'center', border: '1px dashed #b7791f', background: 'rgb(183 121 31 / 0.08)', color: '#92600e' }
  }
  switch (element.control) {
    case 'column':
      return { ...font, border: edge, background: PAPER.face, paddingInline: 2 }
    case 'compute':
      return { ...font, border: `1px dashed ${PAPER.edge}`, paddingInline: 2, fontFamily: font.fontFamily ?? 'ui-monospace, monospace' }
    case 'rectangle':
      return { border: `1px solid ${PAPER.ink}` }
    case 'roundrectangle':
      return { border: `1px solid ${PAPER.ink}`, borderRadius: 6 }
    case 'ellipse':
      return { border: `1px solid ${PAPER.ink}`, borderRadius: '50%' }
    case 'bitmap':
      return { ...font, justifyContent: 'center', border: `1px dotted ${PAPER.faint}`, color: PAPER.faint }
    case 'button':
      return { ...font, justifyContent: 'center', border: edge, borderRadius: 3, background: PAPER.face }
    case 'groupbox':
      return { ...font, alignItems: 'flex-start', border: `1px solid ${PAPER.edge}`, borderRadius: 3, paddingInline: 4 }
    case 'text':
      return { ...font, paddingInline: 2 }
    default:
      return font
  }
}

function ControlContent({ element }: { element: LabElement }) {
  if (element.category === 'unrepresented') return <span className="truncate px-1">{element.keyword}</span>
  switch (element.control) {
    case 'line':
    case 'rectangle':
    case 'roundrectangle':
    case 'ellipse':
      return null
    case 'bitmap':
      return <span className="truncate px-1">imagem{element.caption ? `: ${element.caption}` : ''}</span>
    case 'compute':
      return <span className="truncate">{element.caption ? `=${element.caption}` : '=?'}</span>
    default:
      return <span className="truncate">{element.caption ?? element.name ?? ''}</span>
  }
}

interface BandStripProps {
  band: LabBand
  height: number
  selected: boolean
  onSelect: (id: string) => void
}

function BandStrip({ band, height, selected, onSelect }: BandStripProps) {
  const group = band.id.includes('.')
  return (
    <button
      type="button"
      data-element-id={band.sourceId ?? undefined}
      title={`${band.label} · ${band.height !== null ? `altura ${band.height}` : 'altura não informada'}`}
      aria-label={`Banda ${band.label}`}
      aria-pressed={selected}
      disabled={band.sourceId === null}
      onClick={(event) => {
        event.stopPropagation()
        if (band.sourceId) onSelect(band.sourceId)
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

/** Recomeça em 0 em cada banda, como o Y dos controles. */
function BandRuler({ height, zoom }: { height: number; zoom: number }) {
  const minor = tickStep(zoom)
  const label = minor * 5
  const ticks = Array.from({ length: Math.floor(height / minor) + 1 }, (_, index) => index * minor)
  return (
    <svg data-testid="band-ruler" width={V_RULER} height={height * zoom} className="block border-b border-line-strong">
      {ticks.map((tick) => {
        const y = Math.round(tick * zoom) + 0.5
        const size = tick % label === 0 ? 6 : 3
        return (
          <g key={tick}>
            <line x1={V_RULER - size} x2={V_RULER} y1={y} y2={y} className="stroke-line-strong" />
            {tick > 0 && tick % label === 0 && height * zoom - tick * zoom > 8 && (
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
function tickStep(zoom: number): number {
  const target = 10 / zoom
  for (const step of [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000]) if (step >= target) return step
  return 2000
}

function Ruler({ width, zoom }: { width: number; zoom: number }) {
  const minor = tickStep(zoom)
  const label = minor * 10
  const ticks = Array.from({ length: Math.floor(width / minor) + 1 }, (_, index) => index * minor)
  return (
    <svg aria-hidden width={width * zoom} height={24} className="block shrink-0 overflow-visible border-b border-line">
      {ticks.map((tick) => {
        const x = Math.round(tick * zoom) + 0.5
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
