import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import { contentHeight, objectsIn, type DemoBand, type DemoDocument, type DemoObject, type SectionId } from '../model'
import { OBJECT_KINDS } from '../object-kinds'
import { ObjectView } from './ObjectView'

/** Width of the band strip at the left of the paper. */
export const GUTTER = 92
/** For phones: only the band name fits. */
export const GUTTER_COMPACT = 64

/** A thin line would be almost impossible to click. */
const MIN_HIT = 9

interface LayoutCanvasProps {
  doc: DemoDocument
  zoom: number
  gutter: number
  showGrid: boolean
  selectedId: string | null
  onSelect: (id: string) => void
}

export function LayoutCanvas({ doc, zoom, gutter, showGrid, selectedId, onSelect }: LayoutCanvasProps) {
  const height = contentHeight(doc.bands)
  const values = { ...doc.values, ...doc.rows[0] }
  // Fewer dots when they would be too close together to read the text over them.
  const gridStep = zoom < 0.5 ? 40 : zoom < 0.9 ? 20 : 10
  // `--px` is one screen pixel at any zoom: selection and grid keep their thickness.
  const scaled = { width: doc.width, height, transform: `scale(${zoom})`, '--px': `${1 / zoom}px` } as CSSProperties

  function renderObjects(section: SectionId) {
    return objectsIn(doc, section).map(object => (
      <CanvasObject
        key={object.name}
        object={object}
        value={values[object.name]}
        selected={object.name === selectedId}
        onSelect={onSelect}
      />
    ))
  }

  return (
    <div className="mx-auto w-max pb-8 pr-4">
      <div className="sticky top-0 z-20 flex bg-frame">
        <div
          aria-hidden
          className="sticky left-0 z-10 flex h-6 items-center justify-end bg-frame pr-2 text-[11px] text-ink-faint"
          style={{ width: gutter }}
        >
          px
        </div>
        <Ruler width={doc.width} zoom={zoom} />
      </div>

      <div className="flex">
        <div className="sticky left-0 z-10 shrink-0 bg-frame" style={{ width: gutter }}>
          {doc.bands.map(band => (
            <BandStrip
              key={band.id}
              band={band}
              height={band.height * zoom}
              showHeight={gutter === GUTTER}
              selected={band.id === selectedId}
              onSelect={onSelect}
            />
          ))}
        </div>

        <div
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
                  <div key={band.id} className="relative" style={{ height: band.height }}>
                    <div
                      aria-hidden
                      className={cn('absolute inset-0', selected && 'bg-accent/[0.07]')}
                      style={{ boxShadow: `inset 0 calc(-1 * var(--px)) 0 ${selected ? 'rgb(var(--accent))' : '#7f8a98'}` }}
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

/** Covers the paper without taking clicks meant for what is below it. */
function Layer({ children }: { children: React.ReactNode }) {
  return <div className="pointer-events-none absolute inset-0">{children}</div>
}

interface CanvasObjectProps {
  object: DemoObject
  value?: string
  selected: boolean
  onSelect: (id: string) => void
}

function CanvasObject({ object, value, selected, onSelect }: CanvasObjectProps) {
  const pad = Math.max(0, (MIN_HIT - object.height) / 2)
  const isContainer = object.kind === 'rectangle' || object.kind === 'groupbox'
  return (
    <button
      type="button"
      data-canvas-id={object.name}
      aria-label={`${OBJECT_KINDS[object.kind].label} ${object.name}`}
      aria-pressed={selected}
      onClick={event => {
        event.stopPropagation()
        onSelect(object.name)
      }}
      className="group pointer-events-auto absolute block cursor-default scroll-mb-6 scroll-ml-28 scroll-mr-6 scroll-mt-10 text-left outline-none"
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
            ? 'bg-accent/10 [box-shadow:0_0_0_calc(2*var(--px))_rgb(var(--accent)),0_0_0_calc(3*var(--px))_#fff]'
            : 'group-hover:[box-shadow:0_0_0_var(--px)_rgb(var(--accent)),0_0_0_calc(2*var(--px))_#fff]',
          'group-focus-visible:[box-shadow:0_0_0_calc(2*var(--px))_#fff,0_0_0_calc(4*var(--px))_rgb(var(--accent))]',
        )}
      />
    </button>
  )
}

interface BandStripProps {
  band: DemoBand
  height: number
  showHeight: boolean
  selected: boolean
  onSelect: (id: string) => void
}

function BandStrip({ band, height, showHeight, selected, onSelect }: BandStripProps) {
  return (
    <button
      type="button"
      data-canvas-id={band.id}
      title={band.name}
      aria-label={`Banda ${band.name}`}
      aria-pressed={selected}
      onClick={event => {
        event.stopPropagation()
        onSelect(band.id)
      }}
      className={cn(
        'focus-ring-inset relative flex w-full cursor-default scroll-mt-10 items-center justify-between gap-1 border-b border-line-strong pl-2.5 pr-2 text-[11px] leading-none transition-colors',
        selected ? 'bg-accent/15 font-medium text-ink' : 'bg-raised text-ink-muted hover:text-ink',
      )}
      style={{ height }}
    >
      <span
        aria-hidden
        className={cn('absolute inset-y-0 left-0 w-[3px]', selected ? 'bg-accent' : 'bg-line-strong')}
      />
      {/* At low zoom the strip is shorter than the text; the tooltip still names it. */}
      {height >= 12 && (
        <>
          {band.name}
          {showHeight && <span className="tabular-nums text-ink-faint">{band.height}</span>}
        </>
      )}
    </button>
  )
}

function Ruler({ width, zoom }: { width: number; zoom: number }) {
  const minor = zoom >= 0.75 ? 10 : 50
  const labelStep = zoom < 0.5 ? 200 : 100
  const ticks = Array.from({ length: Math.floor(width / minor) + 1 }, (_, index) => index * minor)
  return (
    <svg aria-hidden width={width * zoom} height={24} className="block shrink-0 overflow-visible">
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
