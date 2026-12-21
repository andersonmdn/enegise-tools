import { useEffect, useRef, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import {
  contentHeight,
  designValues,
  objectsIn,
  type DemoBand,
  type DemoDocument,
  type DemoObject,
  type SectionId,
} from '../model'
import { OBJECT_KINDS } from '../object-kinds'
import { ObjectView } from './ObjectView'

/** Width of the vertical ruler, between the band strip and the paper. */
const V_RULER = 18
/** Band strip plus vertical ruler, at the left of the paper. */
export const GUTTER = 84 + V_RULER
/** For phones: only the band name fits, and the ruler is left out. */
export const GUTTER_COMPACT = 64

/** A thin line would be almost impossible to click. */
const MIN_HIT = 9

const NEXT_KEYS: Record<string, 1 | -1> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }

interface LayoutCanvasProps {
  doc: DemoDocument
  zoom: number
  gutter: number
  showGrid: boolean
  selectedId: string | null
  onSelect: (id: string) => void
  /** Moves the selection to the next or previous object, as the toolbar does. */
  onNavigate: (direction: 1 | -1) => void
}

export function LayoutCanvas({ doc, zoom, gutter, showGrid, selectedId, onSelect, onNavigate }: LayoutCanvasProps) {
  const paperRef = useRef<HTMLDivElement>(null)
  const height = contentHeight(doc.bands)
  const values = designValues(doc)
  const showRuler = gutter === GUTTER
  // Fewer dots when they would be too close together to read the text over them.
  const gridStep = zoom < 0.5 ? 40 : zoom < 0.9 ? 20 : 10
  // `--px` is one screen pixel at any zoom: selection and grid keep their thickness.
  const scaled = { width: doc.width, height, transform: `scale(${zoom})`, '--px': `${1 / zoom}px` } as CSSProperties
  // Only one object is in the tab order; the arrows move between the others (roving tabindex).
  const tabStop = doc.objects.some(o => o.name === selectedId) ? selectedId : doc.objects[0]?.name

  // When the keyboard is already on the paper, it follows the selection.
  useEffect(() => {
    const paper = paperRef.current
    if (!selectedId || !paper?.contains(document.activeElement)) return
    paper.querySelector<HTMLElement>(`[data-canvas-id="${selectedId}"]`)?.focus({ preventScroll: true })
  }, [selectedId])

  function renderObjects(section: SectionId) {
    return objectsIn(doc, section).map(object => (
      <CanvasObject
        key={object.name}
        object={object}
        value={values[object.name]}
        selected={object.name === selectedId}
        tabbable={object.name === tabStop}
        onSelect={onSelect}
      />
    ))
  }

  return (
    <div className="mx-auto w-max pb-8 pr-4">
      <div className="sticky top-0 z-20 flex bg-frame">
        <div
          aria-hidden
          className="sticky left-0 z-10 flex h-6 items-center justify-end border-b border-r border-line bg-frame pr-1.5 text-[10px] text-ink-faint"
          style={{ width: gutter }}
        >
          px
        </div>
        <Ruler width={doc.width} zoom={zoom} />
      </div>

      <div className="flex">
        <div className="sticky left-0 z-10 flex shrink-0 bg-frame" style={{ width: gutter }}>
          <div className="min-w-0 flex-1">
            {doc.bands.map(band => (
              <BandStrip
                key={band.id}
                band={band}
                height={band.height * zoom}
                selected={band.id === selectedId}
                onSelect={onSelect}
              />
            ))}
          </div>
          {showRuler && (
            <div aria-hidden className="border-r border-line" style={{ width: V_RULER }}>
              {doc.bands.map(band => (
                <BandRuler key={band.id} height={band.height} zoom={zoom} />
              ))}
            </div>
          )}
        </div>

        <div
          ref={paperRef}
          onKeyDown={event => {
            const direction = NEXT_KEYS[event.key]
            if (!direction || event.ctrlKey || event.metaKey || event.altKey) return
            event.preventDefault()
            onNavigate(direction)
          }}
          className="relative shrink-0 shadow-[0_1px_4px_rgb(0_0_0/0.28)]"
          style={{ width: doc.width * zoom, height: height * zoom, colorScheme: 'light' }}
        >
          <div className="absolute left-0 top-0 origin-top-left" style={scaled}>
            <div className="absolute inset-0">
              {doc.bands.map(band => (
                <div key={band.id} style={{ height: band.height, background: band.fill }} />
              ))}
            </div>
            {showGrid && (
              <div
                data-testid="canvas-grid"
                aria-hidden
                className="absolute inset-0"
                style={{
                  backgroundImage:
                    'radial-gradient(circle, #b9c1cc calc(0.7 * var(--px)), transparent calc(1.1 * var(--px)))',
                  backgroundSize: `${gridStep}px ${gridStep}px`,
                  backgroundPosition: `${-gridStep / 2}px ${-gridStep / 2}px`,
                }}
              />
            )}
            <Layer>{renderObjects('background')}</Layer>
            <Layer>
              {doc.bands.map(band => {
                const selected = band.id === selectedId
                return (
                  <div key={band.id} data-band={band.id} className="relative" style={{ height: band.height }}>
                    <div
                      aria-hidden
                      className={cn('absolute inset-0', selected && 'bg-accent/[0.07]')}
                      style={{
                        // The band boundary: a dashed line for the end of each band, accent when selected.
                        boxShadow: selected
                          ? 'inset 0 0 0 calc(2 * var(--px)) rgb(var(--accent))'
                          : `inset 0 calc(-1 * var(--px)) 0 ${isGroupBand(band) ? '#9b8bb4' : '#7f8a98'}`,
                      }}
                    />
                    {renderObjects(band.id)}
                  </div>
                )
              })}
            </Layer>
            <Layer>{renderObjects('foreground')}</Layer>
          </div>
        </div>
      </div>
    </div>
  )
}

function isGroupBand(band: DemoBand): boolean {
  return band.kind === 'group-header' || band.kind === 'group-trailer'
}

/** Covers the paper without taking clicks meant for what is below it. */
function Layer({ children }: { children: React.ReactNode }) {
  return <div className="pointer-events-none absolute inset-0">{children}</div>
}

interface CanvasObjectProps {
  object: DemoObject
  value?: string
  selected: boolean
  tabbable: boolean
  onSelect: (id: string) => void
}

/** Corners and middles of the box, as percentages. Only drawn: the prototype does not resize. */
const HANDLES = [
  [0, 0], [50, 0], [100, 0],
  [0, 50], [100, 50],
  [0, 100], [50, 100], [100, 100],
] as const

function CanvasObject({ object, value, selected, tabbable, onSelect }: CanvasObjectProps) {
  const pad = Math.max(0, (MIN_HIT - object.height) / 2)
  const isContainer = object.kind === 'rectangle' || object.kind === 'groupbox'
  return (
    <button
      type="button"
      data-canvas-id={object.name}
      aria-label={`${OBJECT_KINDS[object.kind].label} ${object.name}`}
      aria-pressed={selected}
      tabIndex={tabbable ? 0 : -1}
      onClick={event => {
        event.stopPropagation()
        onSelect(object.name)
      }}
      className="group pointer-events-auto absolute block cursor-default scroll-mb-6 scroll-ml-32 scroll-mr-6 scroll-mt-10 text-left outline-none"
      style={{
        left: object.x,
        top: object.y - pad,
        width: object.width,
        height: object.height + pad * 2,
        paddingBlock: pad,
        // Keeps the outline above the neighbours, without a container covering its content.
        zIndex: selected && !isContainer ? 1 : undefined,
      }}
    >
      <ObjectView object={object} value={value} design />
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-0',
          // The white ring keeps the accent visible over dark objects of the document.
          selected
            ? 'bg-accent/10 [box-shadow:0_0_0_calc(1.5*var(--px))_rgb(var(--accent)),0_0_0_calc(2.5*var(--px))_#fff]'
            : 'group-hover:[box-shadow:0_0_0_var(--px)_rgb(var(--accent)),0_0_0_calc(2*var(--px))_#fff]',
          'group-focus-visible:[box-shadow:0_0_0_calc(2*var(--px))_#fff,0_0_0_calc(4*var(--px))_rgb(var(--accent))]',
        )}
      >
        {selected &&
          HANDLES.map(([left, top]) => (
            <span
              key={`${left}-${top}`}
              data-testid="selection-handle"
              className="absolute border-accent bg-white"
              style={{
                left: `${left}%`,
                top: `${top}%`,
                width: 'calc(6 * var(--px))',
                height: 'calc(6 * var(--px))',
                borderWidth: 'var(--px)',
                transform: 'translate(-50%, -50%)',
              }}
            />
          ))}
      </span>
    </button>
  )
}

interface BandStripProps {
  band: DemoBand
  height: number
  selected: boolean
  onSelect: (id: string) => void
}

function BandStrip({ band, height, selected, onSelect }: BandStripProps) {
  const group = isGroupBand(band)
  return (
    <button
      type="button"
      data-canvas-id={band.id}
      title={`${band.name} · ${band.height} px${band.groupBy ? ` · grupo por ${band.groupBy}` : ''}`}
      aria-label={`Banda ${band.name}`}
      aria-pressed={selected}
      onClick={event => {
        event.stopPropagation()
        onSelect(band.id)
      }}
      className={cn(
        'focus-ring-inset relative flex w-full cursor-default scroll-mt-10 items-end overflow-hidden border-b border-line-strong pb-1 pl-2.5 pr-1.5 text-left text-[11px] leading-none transition-colors',
        selected ? 'bg-accent/15 font-medium text-ink' : 'bg-raised text-ink-muted hover:text-ink',
      )}
      style={{ height }}
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-y-0 left-0 w-[3px]',
          selected ? 'bg-accent' : group ? 'bg-[#9b8bb4]' : 'bg-line-strong',
        )}
      />
      {/* The name sits at the bottom, next to the boundary, as the painter does. Hidden when the band is too short. */}
      {height >= 12 && (
        <span className="flex min-w-0 items-center gap-1">
          <span aria-hidden className="text-[9px] text-ink-faint">▲</span>
          <span className="truncate">{band.name}</span>
        </span>
      )}
    </button>
  )
}

/** Restarts at 0 in each band, as the Y of the objects does. */
function BandRuler({ height, zoom }: { height: number; zoom: number }) {
  const minor = zoom >= 0.75 ? 10 : 50
  const labelStep = zoom >= 1.5 ? 20 : zoom >= 0.75 ? 50 : 100
  const ticks = Array.from({ length: Math.floor(height / minor) + 1 }, (_, index) => index * minor)
  return (
    <svg data-testid="band-ruler" width={V_RULER} height={height * zoom} className="block border-b border-line-strong">
      {ticks.map(tick => {
        const y = Math.round(tick * zoom) + 0.5
        const size = tick % 50 === 0 ? 6 : 3
        return (
          <g key={tick}>
            <line x1={V_RULER - size} x2={V_RULER} y1={y} y2={y} className="stroke-line-strong" />
            {tick > 0 && tick % labelStep === 0 && height * zoom - tick * zoom > 8 && (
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

function Ruler({ width, zoom }: { width: number; zoom: number }) {
  const minor = zoom >= 0.75 ? 10 : 50
  const labelStep = zoom < 0.5 ? 200 : 100
  const ticks = Array.from({ length: Math.floor(width / minor) + 1 }, (_, index) => index * minor)
  return (
    <svg aria-hidden width={width * zoom} height={24} className="block shrink-0 overflow-visible border-b border-line">
      {ticks.map(tick => {
        const x = Math.round(tick * zoom) + 0.5
        const size = tick % 100 === 0 ? 8 : tick % 50 === 0 ? 6 : 3
        return (
          <g key={tick}>
            <line x1={x} x2={x} y1={24 - size} y2={24} className="stroke-line-strong" />
            {tick % labelStep === 0 && (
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
