import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { encodeInteger } from '../edit/codecs'
import { downloadBytes } from '../edit/download'
import type { ExportResult } from '../edit/export'
import type { FieldModel } from '../edit/properties'
import { elementTitle, indexElements } from '../model/labels'
import type { Geometry, LabDiagnostic, LabElement } from '../model/types'
import type { LabLoad } from '../read/load'
import { useEditor, type DocumentStatus } from '../use-editor'
import { ChangesPanel } from './ChangesPanel'
import { DesignCanvas } from './DesignCanvas'
import { DiagnosticNavigator } from './DiagnosticNavigator'
import { DiagnosticsPanel } from './DiagnosticsPanel'
import { DocumentBar } from './DocumentBar'
import { EditorToolbar } from './EditorToolbar'
import { ExportDialog } from './ExportDialog'
import { FileSummary } from './FileSummary'
import { PropertiesPanel } from './PropertiesPanel'
import { SourcePanel } from './SourcePanel'
import { StatusBar } from './StatusBar'
import { StructureTree } from './StructureTree'
import { fitZoom, GUTTER, PAPER_MARGIN, stepZoom } from './zoom'

type Loaded = Extract<LabLoad, { status: 'loaded' }>
type Tab = 'properties' | 'changes' | 'source' | 'diagnostics' | 'file'
type PanelId = 'tree' | 'details'

/** De onde veio a seleção: define se o desenho e a árvore rolam até o elemento. */
type Origin = 'canvas' | 'outside'

/** Largura mínima do desenho quando não há controles com posição. */
const MIN_WIDTH = 200
/*
 * Larguras da área de trabalho (não da janela: o menu do site ocupa parte dela). Abaixo delas o
 * painel deixa de ficar ao lado do desenho e abre por cima, sob demanda, como no protótipo.
 */
const DOCK_TREE = 880
const DOCK_BOTH = 1168

interface WorkspaceProps {
  result: Loaded
  onOpen: () => void
  onClose: () => void
  /** Estado do documento, para a página pedir confirmação antes de descartar alterações. */
  onStatusChange: (status: DocumentStatus) => void
}

/**
 * Editor experimental no layout do protótipo: barra do documento, ferramentas, estrutura à
 * esquerda, desenho no centro, detalhes à direita e barra de estado. Recriado a cada arquivo.
 *
 * Uma só seleção para árvore, desenho e painéis; ela é a identidade da instrução, que nenhuma
 * edição muda.
 */
export function Workspace({ result, onOpen, onClose, onStatusChange }: WorkspaceProps) {
  const editor = useEditor(result)
  const { document } = editor
  const elementsById = useMemo(() => indexElements(document), [document])
  const linked = useMemo(
    () => document.diagnostics.filter((diagnostic) => diagnostic.elementId !== null && elementsById.has(diagnostic.elementId)),
    [document, elementsById],
  )
  const byElement = useMemo(() => groupByElement(document.diagnostics), [document])
  const warned = useMemo(
    () =>
      new Set(
        document.diagnostics
          .filter((diagnostic) => diagnostic.severity !== 'info' && diagnostic.elementId !== null)
          .map((diagnostic) => diagnostic.elementId!),
      ),
    [document],
  )

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('properties')
  const [focusedAttr, setFocusedAttr] = useState<number | null>(null)
  const [revealToken, setRevealToken] = useState(0)
  const [activeDiagnosticId, setActiveDiagnosticId] = useState<string | null>(null)
  const [docked, setDocked] = useState<Record<PanelId, boolean>>({ tree: true, details: true })
  const [floating, setFloating] = useState<PanelId | null>(null)
  const [showGrid, setShowGrid] = useState(true)
  const [zoomChoice, setZoomChoice] = useState<number | 'fit'>('fit')
  const [size, setSize] = useState({ workspace: 0, viewport: 0 })
  const [exporting, setExporting] = useState<ExportResult | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const workspaceRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)

  useEffect(() => onStatusChange(editor.status), [editor.status, onStatusChange])

  // Aviso do navegador ao fechar a aba com alterações que não estão em nenhum arquivo.
  useEffect(() => {
    if (editor.status !== 'modified') return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    globalThis.addEventListener('beforeunload', warn)
    return () => globalThis.removeEventListener('beforeunload', warn)
  }, [editor.status])

  useLayoutEffect(() => {
    const workspace = workspaceRef.current
    const viewport = viewportRef.current
    if (!workspace || !viewport) return
    const measure = () => setSize({ workspace: workspace.clientWidth, viewport: viewport.clientWidth })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    // Um observador por elemento: cada um sabe o que mede.
    const viewportObserver = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1]
      if (entry) setSize((current) => ({ ...current, viewport: Math.floor(entry.contentRect.width) }))
    })
    const workspaceObserver = new ResizeObserver(() => setSize((current) => ({ ...current, workspace: workspace.clientWidth })))
    viewportObserver.observe(viewport)
    workspaceObserver.observe(workspace)
    return () => {
      viewportObserver.disconnect()
      workspaceObserver.disconnect()
    }
  }, [])

  const width = Math.max(document.contentWidth, MIN_WIDTH)
  const fitted = fitZoom(size.viewport - GUTTER - PAPER_MARGIN, width)
  const zoom = zoomChoice === 'fit' ? fitted : zoomChoice
  const canDock: Record<PanelId, boolean> = {
    tree: !size.workspace || size.workspace >= DOCK_TREE,
    details: !size.workspace || size.workspace >= DOCK_BOTH,
  }
  const isOpen = (panel: PanelId) => (canDock[panel] ? docked[panel] : floating === panel)

  const selected = selectedId ? (elementsById.get(selectedId) ?? null) : null
  const activeDiagnostic = activeDiagnosticId ? (linked.find((diagnostic) => diagnostic.id === activeDiagnosticId) ?? null) : null
  const newline = { crlf: '\r\n', lf: '\n', cr: '\r', mixed: null, none: null }[result.decoding.lineEndings.kind]

  useEffect(() => {
    if (!selectedId) return
    viewportRef.current?.querySelector(`[data-element-id="${selectedId}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [selectedId, revealToken])

  function select(id: string, origin: Origin, diagnosticId: string | null = null) {
    setSelectedId(id)
    setFocusedAttr(null)
    setActiveDiagnosticId(diagnosticId)
    if (origin === 'outside') setRevealToken((token) => token + 1)
    setTab((current) => (current === 'properties' || current === 'source' ? current : 'properties'))
  }

  function showDiagnostic(diagnostic: LabDiagnostic) {
    if (diagnostic.elementId === null || !elementsById.has(diagnostic.elementId)) return
    select(diagnostic.elementId, 'outside', diagnostic.id)
    setTab('properties')
  }

  function navigate(direction: 1 | -1) {
    const order = document.bands.flatMap((band) => band.elementIds).filter((id) => elementsById.get(id)?.geometry)
    const index = selectedId ? order.indexOf(selectedId) : -1
    const target = index >= 0 ? order[index + direction] : order[0]
    if (target) select(target, 'outside')
  }

  function togglePanel(panel: PanelId) {
    if (canDock[panel]) setDocked((current) => ({ ...current, [panel]: !current[panel] }))
    else setFloating((current) => (current === panel ? null : panel))
  }

  function commitField(field: FieldModel, raw: string) {
    if (!selected) return { ok: false as const, error: 'nenhum elemento selecionado' }
    setMessage(null)
    setActiveDiagnosticId(null)
    return editor.commit(`${field.label} de ${selected.name ?? selected.keyword}`, [
      { ref: { itemKey: selected.id, attrIndex: field.attrIndex }, name: field.name, after: raw },
    ])
  }

  /** Arraste e alças usam o mesmo caminho do painel: inteiros na forma do valor original. */
  function commitGeometry(id: string, geometry: Geometry, label: string) {
    const element = elementsById.get(id)
    if (!element?.attrs) return
    const values: Record<string, number> =
      geometry.kind === 'box'
        ? { x: geometry.x, y: geometry.y, width: geometry.width, height: geometry.height }
        : { x1: geometry.x1, y1: geometry.y1, x2: geometry.x2, y2: geometry.y2 }
    const sets = []
    for (const [name, value] of Object.entries(values)) {
      const attrIndex = element.attrs.findIndex((attr) => attr.name.toLowerCase() === name)
      if (attrIndex < 0) return
      const attr = element.attrs[attrIndex]
      const encoded = encodeInteger(String(value), attr.raw)
      if (!encoded.ok) return
      sets.push({ ref: { itemKey: id, attrIndex }, name: attr.name, after: encoded.raw })
    }
    setMessage(null)
    setActiveDiagnosticId(null)
    editor.commit(`${label} ${element.name ?? element.keyword}`, sets)
  }

  function download(bytes: Uint8Array, fileName: string) {
    downloadBytes(bytes, fileName)
    editor.markExported()
    setExporting(null)
    setMessage(`Exportado como ${fileName}`)
  }

  function onKeyDown(event: KeyboardEvent) {
    const target = event.target as HTMLElement
    // Eventos de diálogos (portal) também sobem até aqui: com o diálogo aberto, o documento não muda.
    if (target.closest('[role="dialog"]')) return
    const typing = target.closest('input, textarea, select, [contenteditable="true"]') !== null
    if ((event.ctrlKey || event.metaKey) && !event.altKey && !typing) {
      const key = event.key.toLowerCase()
      if (key === 'z' && !event.shiftKey) {
        event.preventDefault()
        editor.undo()
        return
      }
      if (key === 'y' || (key === 'z' && event.shiftKey)) {
        event.preventDefault()
        editor.redo()
        return
      }
    }
    if (event.key === 'Escape' && !typing) {
      if (floating) setFloating(null)
      else setSelectedId(null)
    }
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: 'properties', label: 'Propriedades' },
    { id: 'changes', label: `Alterações (${editor.diffs.length})` },
    { id: 'source', label: 'Origem no SRD' },
    { id: 'diagnostics', label: `Diagnósticos (${document.diagnostics.length})` },
    { id: 'file', label: 'Arquivo' },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown}>
      <DocumentBar
        fileName={result.file.name}
        status={editor.status}
        canClose
        onOpen={onOpen}
        onClose={onClose}
        onExport={() => setExporting(editor.exportFile())}
      />
      <EditorToolbar
        zoom={zoom}
        isFit={zoomChoice === 'fit'}
        showGrid={showGrid}
        showTree={isOpen('tree')}
        showDetails={isOpen('details')}
        canUndo={editor.canUndo}
        canRedo={editor.canRedo}
        undoLabel={editor.undoLabel}
        redoLabel={editor.redoLabel}
        canCenter={selected?.geometry != null}
        onUndo={editor.undo}
        onRedo={editor.redo}
        onZoomStep={(direction) => setZoomChoice(stepZoom(zoom, direction))}
        onZoomReset={() => setZoomChoice(1)}
        onFit={() => setZoomChoice('fit')}
        onToggleGrid={() => setShowGrid((show) => !show)}
        onToggleTree={() => togglePanel('tree')}
        onToggleDetails={() => togglePanel('details')}
        onNavigate={navigate}
        onCenter={() =>
          viewportRef.current?.querySelector(`[data-element-id="${selectedId}"]`)?.scrollIntoView?.({ block: 'center', inline: 'center' })
        }
      />

      <div ref={workspaceRef} className="relative flex min-h-0 flex-1">
        {isOpen('tree') && (
          <Panel title="Estrutura" side="left" floating={!canDock.tree} onClose={() => setFloating(null)}>
            <StructureTree
              document={document}
              elementsById={elementsById}
              selectedId={selectedId}
              revealToken={revealToken}
              warned={warned}
              onSelect={(id) => select(id, 'outside')}
            />
          </Panel>
        )}

        <section aria-label="Visualização do DataWindow" className="flex min-w-0 flex-1 flex-col">
          {selected && <Absence element={selected} />}
          <div
            ref={viewportRef}
            data-testid="layout-viewport"
            // Uma região rolável precisa ser alcançável pelo teclado.
            tabIndex={0}
            onClick={() => setSelectedId(null)}
            className="focus-ring-inset min-h-0 flex-1 overflow-auto bg-frame"
            style={{ scrollbarGutter: 'stable' }}
          >
            <DesignCanvas
              document={document}
              elementsById={elementsById}
              width={width}
              zoom={zoom}
              showGrid={showGrid}
              selectedId={selectedId}
              onSelect={(id) => select(id, 'canvas')}
              onNavigate={navigate}
              onGeometry={commitGeometry}
            />
          </div>
        </section>

        {isOpen('details') && (
          <Panel title="Detalhes" side="right" floating={!canDock.details} onClose={() => setFloating(null)}>
            <div role="tablist" aria-label="Painel de detalhes" className="flex shrink-0 flex-wrap gap-0.5 border-b p-1.5">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  onClick={() => setTab(item.id)}
                  className={cn(
                    'focus-ring rounded px-2 py-1 text-xs font-medium transition-colors coarse:py-2.5',
                    tab === item.id ? 'bg-accent/15 text-ink' : 'text-ink-muted hover:bg-raised hover:text-ink',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div role="tabpanel" aria-label={tabs.find((item) => item.id === tab)!.label} className="min-h-0 flex-1 overflow-auto">
              {tab === 'properties' && (
                <>
                  {activeDiagnostic && (
                    <DiagnosticNavigator
                      active={activeDiagnostic}
                      linked={linked}
                      onShow={showDiagnostic}
                      onList={() => setTab('diagnostics')}
                    />
                  )}
                  <PropertiesPanel
                    element={selected}
                    elementsById={elementsById}
                    diagnostics={selected ? (byElement.get(selected.id) ?? []) : []}
                    onSelect={(id) => select(id, 'outside')}
                    onFocusAttr={(index) => {
                      setFocusedAttr(index)
                      setTab('source')
                    }}
                    originalRaw={(attrIndex) => (selected ? editor.originalRaw({ itemKey: selected.id, attrIndex }) : null)}
                    newline={newline}
                    onCommit={commitField}
                  />
                </>
              )}
              {tab === 'changes' && (
                <ChangesPanel
                  diffs={editor.diffs}
                  elementsById={elementsById}
                  onSelect={(id) => select(id, 'outside')}
                  onRestore={editor.restore}
                />
              )}
              {tab === 'source' && (
                <SourcePanel source={document.source} element={selected} focusedAttr={focusedAttr} onFocusAttr={setFocusedAttr} />
              )}
              {tab === 'diagnostics' && (
                <DiagnosticsPanel
                  diagnostics={document.diagnostics}
                  elementsById={elementsById}
                  activeId={activeDiagnosticId}
                  onShow={showDiagnostic}
                />
              )}
              {tab === 'file' && <FileSummary result={result} />}
            </div>
          </Panel>
        )}
      </div>

      <StatusBar document={document} selected={selected} changes={editor.diffs.length} message={message} />

      <Dialog open={exporting !== null} onOpenChange={(open) => !open && setExporting(null)}>
        {exporting && (
          <ExportDialog originalName={result.file.name} result={exporting} onDownload={download} onCancel={() => setExporting(null)} />
        )}
      </Dialog>
    </div>
  )
}

/** Por que o elemento selecionado não aparece no desenho. */
function Absence({ element }: { element: LabElement }) {
  let text: string | null = null
  if (element.category === 'control' || element.category === 'unrepresented') {
    if (element.geometry === null) text = `${elementTitle(element)} não aparece no desenho: ${element.notDrawnReason}.`
  } else if (element.category !== 'band' && element.category !== 'group') {
    text = `${elementTitle(element)}: instrução sem representação no desenho.`
  }
  if (!text) return null
  return (
    <p role="note" className="shrink-0 border-b bg-warning/10 px-3 py-1.5 text-sm text-ink">
      {text}
    </p>
  )
}

const SIDES = {
  left: { docked: 'w-64 border-r', floating: 'sm:right-auto sm:w-64 sm:border-r' },
  right: { docked: 'w-80 border-l', floating: 'sm:left-auto sm:w-80 sm:border-l' },
}

interface PanelProps {
  title: string
  side: keyof typeof SIDES
  /** Por cima do desenho em vez de ao lado; no celular, uma folha na parte de baixo. */
  floating: boolean
  onClose: () => void
  children: React.ReactNode
}

function Panel({ title, side, floating, onClose, children }: PanelProps) {
  return (
    <aside
      aria-label={title}
      className={cn(
        'flex min-h-0 shrink-0 flex-col bg-surface',
        floating && 'absolute inset-x-0 bottom-0 z-30 h-3/5 border-t shadow-overlay sm:top-0 sm:h-auto sm:border-t-0',
        floating ? SIDES[side].floating : SIDES[side].docked,
      )}
    >
      {floating && (
        <div className="flex h-8 shrink-0 items-center justify-between border-b bg-raised pl-3 pr-1 coarse:h-11">
          <h2 className="text-xs font-medium text-ink-muted">{title}</h2>
          <Button variant="ghost" size="icon" aria-label={`Fechar ${title.toLowerCase()}`} onClick={onClose} className="size-6 coarse:size-11">
            <X aria-hidden />
          </Button>
        </div>
      )}
      {children}
    </aside>
  )
}

function groupByElement(diagnostics: readonly LabDiagnostic[]): ReadonlyMap<string, LabDiagnostic[]> {
  const map = new Map<string, LabDiagnostic[]>()
  for (const diagnostic of diagnostics) {
    if (diagnostic.elementId === null) continue
    const list = map.get(diagnostic.elementId)
    if (list) list.push(diagnostic)
    else map.set(diagnostic.elementId, [diagnostic])
  }
  return map
}
