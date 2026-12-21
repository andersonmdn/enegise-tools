import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useMediaQuery } from '@/hooks/useMediaQuery'
import { cn } from '@/lib/utils'
import { DocumentHeader, type ViewMode } from './components/DocumentHeader'
import { GUTTER, GUTTER_COMPACT, LayoutCanvas } from './components/LayoutCanvas'
import { ObjectsPanel } from './components/ObjectsPanel'
import { PreviewCanvas } from './components/PreviewCanvas'
import { PropertiesPanel } from './components/PropertiesPanel'
import { StatusBar } from './components/StatusBar'
import { Toolbar } from './components/Toolbar'
import { COMFORTABLE_ZOOM, findSelected, fitZoom, objectsIn, READABLE_ZOOM, stepZoom, type SectionId } from './model'
import { SCENARIOS } from './scenarios'

const DOCUMENTS = SCENARIOS

/** Space kept free around the paper when it is fitted to the width. */
const MARGIN = 32

/*
 * Widths of the work area, not of the window: the hub sidebar takes part of it.
 * A panel is docked only if about 640px are left for the canvas; otherwise it floats, on demand.
 */
const DOCK_OBJECTS = 880
const DOCK_BOTH = 1168
const NARROW_CANVAS = 480

type PanelId = 'objects' | 'properties'

/** Visual UX prototype with fictitious data. Independent from `features/datawindow-editor`. */
export default function DataWindowEditorPrototype() {
  // D-08: editing belongs to the desktop, so smaller screens open in Visualizar.
  const isDesktop = useMediaQuery('(min-width: 1024px)')
  const [doc, setDoc] = useState(DOCUMENTS[0])
  const [mode, setMode] = useState<ViewMode>(isDesktop ? 'layout' : 'preview')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<ReadonlySet<SectionId>>(new Set())
  const [showGrid, setShowGrid] = useState(true)
  const [docked, setDocked] = useState<Record<PanelId, boolean>>({ objects: true, properties: true })
  const [floating, setFloating] = useState<PanelId | null>(null)
  /** `auto` fits the width within a comfortable range: it neither shrinks the text too much nor blows it up. */
  const [zoomChoice, setZoomChoice] = useState<number | 'fit' | 'auto'>('auto')
  const [size, setSize] = useState({ workspace: 0, viewport: 0 })
  const workspaceRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLElement>(null)

  const isLayout = mode === 'layout'
  const canDock: Record<PanelId, boolean> = {
    objects: !size.workspace || size.workspace >= DOCK_OBJECTS,
    properties: !size.workspace || size.workspace >= DOCK_BOTH,
  }
  const isOpen = (panel: PanelId) => isLayout && (canDock[panel] ? docked[panel] : floating === panel)
  const openFloating = isLayout && floating && !canDock[floating] ? floating : null

  const gutter = size.viewport && size.viewport < NARROW_CANVAS ? GUTTER_COMPACT : GUTTER
  const fitted = fitZoom(size.viewport - MARGIN - (isLayout ? gutter : 0), doc.width)
  const zoom =
    zoomChoice === 'fit' ? fitted : zoomChoice === 'auto' ? Math.min(Math.max(fitted, READABLE_ZOOM), COMFORTABLE_ZOOM) : zoomChoice
  const selected = findSelected(doc, selectedId)

  useLayoutEffect(() => {
    const workspace = workspaceRef.current!
    const viewport = viewportRef.current!
    const measure = () => setSize({ workspace: workspace.clientWidth, viewport: viewport.clientWidth })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(workspace)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [])

  // Ctrl + wheel zooms the canvas, as in desktop editors. React's wheel listener is passive and cannot cancel the page zoom.
  const zoomRef = useRef(zoom)
  useEffect(() => {
    zoomRef.current = zoom
  }, [zoom])
  useEffect(() => {
    const viewport = viewportRef.current!
    // A touchpad pinch sends many small deltas: one zoom step only for each notch of a mouse wheel.
    const NOTCH = 50
    let pending = 0
    function onWheel(event: WheelEvent) {
      if (!event.ctrlKey && !event.metaKey) return
      event.preventDefault()
      pending += event.deltaY
      if (Math.abs(pending) < NOTCH) return
      // Updated here too, so that events arriving before the next render step from the new level.
      zoomRef.current = stepZoom(zoomRef.current, pending < 0 ? 1 : -1)
      pending = 0
      setZoomChoice(zoomRef.current)
    }
    viewport.addEventListener('wheel', onWheel, { passive: false })
    return () => viewport.removeEventListener('wheel', onWheel)
  }, [])

  // The tree does the same for its own rows.
  useEffect(() => {
    if (!selectedId) return
    viewportRef.current
      ?.querySelector(`[data-canvas-id="${selectedId}"]`)
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selectedId])

  function changeDocument(name: string) {
    setDoc(DOCUMENTS.find(d => d.name === name)!)
    setSelectedId(null)
    setCollapsed(new Set())
    viewportRef.current!.scrollTop = 0
    viewportRef.current!.scrollLeft = 0
  }

  function select(id: string) {
    setSelectedId(id)
    const object = doc.objects.find(o => o.name === id)
    if (object && collapsed.has(object.section)) toggleSection(object.section)
  }

  function toggleSection(section: SectionId) {
    const next = new Set(collapsed)
    if (!next.delete(section)) next.add(section)
    setCollapsed(next)
  }

  function navigate(direction: 1 | -1) {
    const order = [...doc.bands, ...doc.layers].flatMap(section => objectsIn(doc, section.id))
    const index = order.findIndex(o => o.name === selectedId)
    // From a band, or from nothing, start at its first object.
    const target =
      index >= 0 ? order[index + direction] : (order.find(o => o.section === selectedId) ?? order[0])
    if (target) select(target.name)
  }

  function centerSelection() {
    viewportRef.current
      ?.querySelector(`[data-canvas-id="${selectedId}"]`)
      ?.scrollIntoView({ block: 'center', inline: 'center' })
  }

  function togglePanel(panel: PanelId) {
    if (canDock[panel]) setDocked({ ...docked, [panel]: !docked[panel] })
    else setFloating(floating === panel ? null : panel)
  }

  function closeFloating() {
    document.getElementById(`toggle-${floating}`)?.focus()
    setFloating(null)
  }

  function panelProps(panel: PanelId) {
    return { floating: !canDock[panel], onClose: closeFloating }
  }

  return (
    <div className="flex h-full min-h-[480px] flex-col">
      <DocumentHeader
        doc={doc}
        documents={DOCUMENTS}
        mode={mode}
        onDocumentChange={changeDocument}
        onModeChange={setMode}
      />
      <Toolbar
        isLayout={isLayout}
        zoom={zoom}
        isFit={zoomChoice !== 'auto' ? zoomChoice === 'fit' : zoom === fitted}
        showGrid={showGrid}
        showObjects={isOpen('objects')}
        showProperties={isOpen('properties')}
        canCenter={selected !== null && selected.type !== 'layer'}
        onZoomStep={direction => setZoomChoice(stepZoom(zoom, direction))}
        onZoomReset={() => setZoomChoice(1)}
        onFit={() => setZoomChoice('fit')}
        onToggleGrid={() => setShowGrid(!showGrid)}
        onToggleObjects={() => togglePanel('objects')}
        onToggleProperties={() => togglePanel('properties')}
        onNavigate={navigate}
        onCenter={centerSelection}
      />
      {isLayout && !isDesktop && (
        <p className="shrink-0 border-b bg-raised px-4 py-1.5 text-xs text-ink-muted">
          A edição será feita no computador. Em telas menores, o Layout serve só para consulta.
        </p>
      )}

      <div
        ref={workspaceRef}
        className="relative flex min-h-0 flex-1"
        onKeyDown={event => {
          if (event.key !== 'Escape') return
          if (openFloating) closeFloating()
          else setSelectedId(null)
        }}
      >
        {isOpen('objects') && (
          <Panel title="Objetos" side="left" {...panelProps('objects')}>
            <ObjectsPanel
              key={doc.name}
              doc={doc}
              selectedId={selectedId}
              collapsed={collapsed}
              onSelect={select}
              onToggle={toggleSection}
            />
          </Panel>
        )}

        <section
          ref={viewportRef}
          aria-label="Canvas"
          // A scrollable region has to be reachable from the keyboard.
          tabIndex={0}
          onClick={() => setSelectedId(null)}
          className="focus-ring-inset min-w-0 flex-1 overflow-auto bg-frame"
        >
          {isLayout ? (
            <LayoutCanvas
              doc={doc}
              zoom={zoom}
              gutter={gutter}
              showGrid={showGrid}
              selectedId={selectedId}
              onSelect={select}
              onNavigate={navigate}
            />
          ) : (
            <PreviewCanvas doc={doc} zoom={zoom} />
          )}
        </section>

        {isOpen('properties') && (
          <Panel title="Propriedades" side="right" {...panelProps('properties')}>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <PropertiesPanel doc={doc} selectedId={selectedId} />
            </div>
          </Panel>
        )}
      </div>

      <StatusBar doc={doc} selectedId={selectedId} isLayout={isLayout} />
    </div>
  )
}

const SIDES = {
  left: { docked: 'w-60 border-r', floating: 'sm:right-auto sm:w-60 sm:border-r' },
  right: { docked: 'w-72 border-l', floating: 'sm:left-auto sm:w-72 sm:border-l' },
}

interface PanelProps {
  title: string
  side: keyof typeof SIDES
  /** Over the canvas instead of beside it; on phones, a sheet at the bottom. */
  floating: boolean
  onClose: () => void
  children: React.ReactNode
}

function Panel({ title, side, floating, onClose, children }: PanelProps) {
  return (
    <section
      aria-label={title}
      className={cn(
        'flex shrink-0 flex-col bg-surface',
        // No `max-*` variants here: the raw `coarse` screen makes Tailwind drop them all.
        floating && 'absolute inset-x-0 bottom-0 z-30 h-3/5 border-t shadow-overlay sm:top-0 sm:h-auto sm:border-t-0',
        floating ? SIDES[side].floating : SIDES[side].docked,
      )}
    >
      <div className="flex h-8 shrink-0 items-center justify-between border-b bg-raised pl-3 pr-1 coarse:h-11">
        <h2 className="text-xs font-medium text-ink-muted">{title}</h2>
        {floating && (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Fechar ${title.toLowerCase()}`}
            onClick={onClose}
            className="size-6 coarse:size-11"
          >
            <X aria-hidden />
          </Button>
        )}
      </div>
      {children}
    </section>
  )
}
