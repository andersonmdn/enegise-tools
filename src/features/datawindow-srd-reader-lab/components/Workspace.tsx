import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ChevronDown,
  Circle,
  Columns3,
  CopyPlus,
  FileCode2,
  Group,
  LayoutGrid,
  ListChecks,
  Image,
  LocateFixed,
  Minus,
  MousePointer2,
  MoveVertical,
  RectangleHorizontal,
  Shapes,
  Sigma,
  SlidersHorizontal,
  Square,
  SquareRoundCorner,
  StretchHorizontal,
  StretchVertical,
  Trash2,
  TriangleAlert,
  Type,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ContextMenu, type ContextAction, type ContextEntry, type ContextMenuState } from '@/components/ui/context-menu'
import { Dialog } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PanelResizer } from '@/components/ui/panel-resizer'
import { cn } from '@/lib/utils'
import { downloadBytes } from '../edit/download'
import type { ExportResult } from '../edit/export'
import { align, clampDelta, distribute, GROWABLE_BAND, equalize, layoutProblem, moveAll, placedOf, relocate, resizeAll, type AlignEdge, type Axis, type Dimension } from '../edit/layout'
import { encodeBatch, type BatchField, type FieldModel } from '../edit/properties'
import { outgoingReferences, removalImpact, scanReferences } from '../edit/references'
import { metricsOf, syntheticItem } from '../edit/synthetic'
import { CREATABLE, createDef, inheritedToReview, pickColumnTemplate, pickTemplate, type PaletteGroup, type TemplatePick } from '../edit/templates'
import {
  bandMoveProblem,
  columnCreationProblem,
  createControl,
  moveToBand,
  nameOf,
  type BandMove,
  duplicateControls,
  duplicationProblem,
  patchItems,
  removalProblem,
  removeAttr,
  removeItems,
  writeAttr,
  writeGeometries,
} from '../edit/structure'
import { dataFields, fieldOfColumn, type DataField } from '../model/fields'
import { elementTitle, indexElements } from '../model/labels'
import type { Geometry, LabDiagnostic, LabElement } from '../model/types'
import type { LabLoad } from '../read/load'
import { fromDisplayX, fromDisplayY, nativeStep, toDisplayWidth, unitScale } from '../rendering/units'
import { useEditor, type CommitResult, type DocumentStatus } from '../use-editor'
import type { PlannedChange } from '../standards/analyze'
import { applyChanges, ordered, standardizeNewColumn } from '../standards/apply'
import { INITIAL_STANDARDS, type StandardsState } from '../standards/session'
import { StandardsDialog } from './StandardsDialog'
import { INITIAL_STANDARDS_VIEW, type StandardsView } from './standards-view'
import { BatchPropertiesPanel } from './BatchPropertiesPanel'
import { DetailToggle, type DetailLevel } from './DetailToggle'
import { DEFAULT_PANEL_WIDTHS, panelBounds, type PanelWidths } from './panel-widths'
import { ChangesPanel } from './ChangesPanel'
import { ConfirmDialog } from './ConfirmDialog'
import { bandHeight, isMovable, type CanvasContextTarget, type CreateKind, type CreateShape, type SelectMode } from './canvas-model'
import { DesignCanvas } from './DesignCanvas'
import { DiagnosticNavigator } from './DiagnosticNavigator'
import { DiagnosticsPanel } from './DiagnosticsPanel'
import { DocumentBar, type WorkspaceMode } from './DocumentBar'
import { DocumentOverview, InspectorPanel } from './InspectorPanel'
import { PresentationView } from './PresentationView'
import { ImageExportDialog, PrintStage } from './VisualOutput'
import { documentCoverage, VISUAL_LABEL } from '../model/coverage'
import { EditorToolbar } from './EditorToolbar'
import { ExportDialog } from './ExportDialog'
import { BandMover } from './BandMover'
import { ExpressionDialog, type ValueRequest } from './ExpressionDialog'
import { FieldsPanel } from './FieldsPanel'
import { FileSummary } from './FileSummary'
import { LayoutToolbar, type ToolbarAction } from './LayoutToolbar'
import { PropertiesPanel } from './PropertiesPanel'
import { SimplePropertiesPanel } from './SimplePropertiesPanel'
import { areaSelection, EMPTY_SELECTION, liveSelection, nextSelection, single, type Selection } from './selection'
import { SourcePanel } from './SourcePanel'
import { StatusBar, type StatusMessage } from './StatusBar'
import { StructureTree } from './StructureTree'
import { fitZoom, GUTTER, PAPER_MARGIN, stepZoom } from './zoom'

type Loaded = Extract<LabLoad, { status: 'loaded' }>
type Tab = 'inspect' | 'document' | 'properties' | 'changes' | 'source' | 'diagnostics' | 'file'
/**
 * Aba da lateral de detalhes. `secondary`: no modo Simples fica no menu "Mais", que preserva o
 * contador (`count`); no Avançado, aparece direto, como as principais.
 */
interface TabDef {
  readonly id: Tab
  readonly label: string
  readonly count?: number
  readonly secondary?: boolean
}
type PanelId = 'tree' | 'details'
type LeftTab = 'tree' | 'fields'
/**
 * Controle aguardando um valor obrigatório (expressão do Compute; arquivo do Bitmap sintético):
 * banda, geometria e modelo já escolhidos no desenho.
 */
interface PendingValue {
  readonly request: ValueRequest
  readonly kind: CreateKind
  readonly pick: Extract<TemplatePick, { ok: true }>
  readonly band: string
  readonly geometry: Geometry
}

/** Tamanho, em pixels CSS a 100%, de um controle criado por clique a partir de modelo sintético. */
const SYNTHETIC_SIZE: Record<CreateKind, readonly [number, number]> = {
  text: [80, 16],
  compute: [80, 16],
  column: [80, 16],
  line: [100, 0],
  rectangle: [60, 40],
  roundrectangle: [60, 40],
  ellipse: [40, 40],
  button: [60, 24],
  groupbox: [160, 80],
  bitmap: [32, 32],
}

/** De onde veio a seleção: define se o desenho e a árvore rolam até o elemento. */
type Origin = 'canvas' | 'outside'

/**
 * Menu contextual aberto: sobre a seleção (aberto num elemento do desenho ou da árvore) ou sobre
 * o ponto vazio de uma banda. As entradas são montadas a cada render a partir do estado atual,
 * com as mesmas ações da barra e dos painéis.
 */
type MenuTarget =
  | { readonly kind: 'selection'; readonly origin: 'canvas' | 'tree' }
  | { readonly kind: 'band'; readonly bandId: string; readonly x: number; readonly y: number }
interface OpenMenu {
  readonly target: MenuTarget
  readonly x: number
  readonly y: number
}
/**
 * Abertura pelo teclado (tecla de menu, Shift+F10): o `contextmenu` que o navegador gera logo
 * depois é ignorado, só uma vez e só onde o editor tem menu próprio (nunca em campos de texto).
 */
const KEYBOARD_MENU_WINDOW = 500

/** Largura mínima do desenho, em pixels CSS a 100%, quando não há controles com posição. */
const MIN_WIDTH = 200
/*
 * Larguras da área de trabalho (não da janela: o menu do site ocupa parte dela). Abaixo delas o
 * painel deixa de ficar ao lado do desenho e abre por cima, sob demanda, como no protótipo.
 */
const DOCK_TREE = 880
const DOCK_BOTH = 1168

/** Setas: direção. Passo em pixels CSS a 100%, convertido para a unidade nativa (`nativeStep`). */
const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const SMALL_STEP = 1
const LARGE_STEP = 10
/** Deslocamento da cópia ao duplicar, em pixels CSS a 100%. */
const DUPLICATE_OFFSET = 8

const CREATE_ICONS: Record<CreateKind, LucideIcon> = {
  text: Type,
  compute: Sigma,
  column: Columns3,
  line: Minus,
  rectangle: Square,
  roundrectangle: SquareRoundCorner,
  ellipse: Circle,
  button: RectangleHorizontal,
  groupbox: Group,
  bitmap: Image,
}
const PALETTE_ORDER: readonly PaletteGroup[] = ['data', 'shape', 'control']
const ALIGN_ACTIONS: readonly { edge: AlignEdge; label: string; icon: ToolbarAction['icon'] }[] = [
  { edge: 'left', label: 'Alinhar à esquerda', icon: AlignStartVertical },
  { edge: 'hcenter', label: 'Alinhar ao centro horizontal', icon: AlignCenterVertical },
  { edge: 'right', label: 'Alinhar à direita', icon: AlignEndVertical },
  { edge: 'top', label: 'Alinhar ao topo', icon: AlignStartHorizontal },
  { edge: 'vmiddle', label: 'Alinhar ao meio', icon: AlignCenterHorizontal },
  { edge: 'bottom', label: 'Alinhar à base', icon: AlignEndHorizontal },
]

interface WorkspaceProps {
  result: Loaded
  onOpen: () => void
  onClose: () => void
  /** Estado do documento, para a página pedir confirmação antes de descartar alterações. */
  onStatusChange: (status: DocumentStatus) => void
  /** Visualizar (padrão do Beta, somente leitura) ou Editar (experimental). */
  initialMode?: WorkspaceMode
  /** Experiência inicial de árvore e propriedades: Simples (PO, padrão) ou Avançado (técnico). */
  initialDetail?: DetailLevel
  onHelp: () => void
  onAbout: () => void
  /**
   * Larguras das laterais escolhidas pelo usuário, guardadas pela página para valer entre arquivos
   * durante a sessão (só memória; nada do documento). Sem elas, valem só para este arquivo.
   */
  panelWidths?: PanelWidths
  onPanelWidthsChange?: (widths: PanelWidths) => void
}

export type { DetailLevel }

/**
 * Editor experimental no layout do protótipo: barra do documento, ferramentas, barra de layout,
 * estrutura à esquerda, desenho no centro, detalhes à direita e barra de estado. Recriado a cada
 * arquivo.
 *
 * Uma só seleção (múltipla) para árvore, desenho e painéis, pela identidade das instruções, que
 * nenhuma edição muda. A **referência** da seleção recebe as alças, o foco do teclado e serve de
 * base para alinhar e igualar dimensões.
 */
export function Workspace({
  result,
  onOpen,
  onClose,
  onStatusChange,
  initialMode = 'view',
  initialDetail = 'simple',
  onHelp,
  onAbout,
  panelWidths,
  onPanelWidthsChange,
}: WorkspaceProps) {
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

  const [mode, setMode] = useState<WorkspaceMode>(initialMode)
  const viewing = mode === 'view'
  const [output, setOutput] = useState<'present' | 'image' | 'print' | null>(null)
  const [coverageNoteOpen, setCoverageNoteOpen] = useState(true)
  const [rawSelection, setSelection] = useState<Selection>(EMPTY_SELECTION)
  const [tab, setTab] = useState<Tab>(initialMode === 'view' ? 'inspect' : 'properties')
  const [focusedAttr, setFocusedAttr] = useState<number | null>(null)
  const [revealToken, setRevealToken] = useState(0)
  const [activeDiagnosticId, setActiveDiagnosticId] = useState<string | null>(null)
  // Na visualização, o desenho é o protagonista: a estrutura começa recolhida.
  const [docked, setDocked] = useState<Record<PanelId, boolean>>({ tree: initialMode !== 'view', details: true })
  const [floating, setFloating] = useState<PanelId | null>(null)
  const [showGrid, setShowGrid] = useState(true)
  const [zoomChoice, setZoomChoice] = useState<number | 'fit'>('fit')
  const [size, setSize] = useState({ workspace: 0, viewport: 0 })
  const [exporting, setExporting] = useState<ExportResult | null>(null)
  const [message, setMessage] = useState<StatusMessage | null>(null)
  const [tool, setTool] = useState<CreateKind | null>(null)
  /** Campo de `table(...)` da ferramenta de inserção de Column. */
  const [toolField, setToolField] = useState<number | null>(null)
  const [leftTab, setLeftTab] = useState<LeftTab>('tree')
  /** Árvore com os itens técnicos (fonte de dados, metadados, instruções sem desenho). Só muda a lista. */
  const [technicalTree, setTechnicalTree] = useState(initialDetail === 'advanced')
  /**
   * Apresentação das propriedades no modo Editar: Simples (PO, padrão) ou Avançado (técnico).
   * Só muda o que o painel mostra: documento, seleção e histórico são os mesmos.
   */
  const [propertiesView, setPropertiesView] = useState<DetailLevel>(initialDetail)
  const shownLeftTab: LeftTab = viewing ? 'tree' : leftTab
  const [pending, setPending] = useState<PendingValue | null>(null)
  const [pendingError, setPendingError] = useState<string | null>(null)
  /** Controles criados nesta sessão a partir de modelo sintético (sem atributos herdados a revisar). */
  const [syntheticKeys, setSyntheticKeys] = useState<ReadonlySet<string>>(new Set())
  const [confirmRemove, setConfirmRemove] = useState<{ readonly ids: readonly string[]; readonly warnings: readonly string[] } | null>(null)
  /** Muda ao soltar as setas: teclas mantidas pressionadas formam uma única operação. */
  const [nudgeToken, setNudgeToken] = useState(0)
  const [menu, setMenu] = useState<OpenMenu | null>(null)
  /** Padrões de DataWindow: perfil e informações do usuário, só na memória deste documento. */
  const [standards, setStandards] = useState<StandardsState>(INITIAL_STANDARDS)
  /** "Aplicar padrão à Column": nome da Column analisada sozinha na janela de Padrões. */
  const [standardsScope, setStandardsScope] = useState<string | null>(null)
  /** Janela de Padrões aberta; o estado dela (marcações, filtros, item em detalhe) sobrevive ao fechar. */
  const [standardsOpen, setStandardsOpen] = useState(false)
  const [standardsView, setStandardsView] = useState<StandardsView>(INITIAL_STANDARDS_VIEW)
  /** Campo da próxima Column inserida com padrão (janela de Padrões, "Nova Column com padrão"). */
  const [standardInsert, setStandardInsert] = useState<number | null>(null)
  /** Larguras pedidas das laterais: da página, se ela as guarda; senão, só deste arquivo. */
  const [ownWidths, setOwnWidths] = useState<PanelWidths>(panelWidths ?? DEFAULT_PANEL_WIDTHS)
  const requestedWidths = panelWidths ?? ownWidths
  const setPanelWidth = (panel: keyof PanelWidths, width: number) => {
    // Laterais ao lado do desenho partem da largura exibida (não da pedida): se a janela estreitou e
    // as contém, ajustar uma não faz a outra nem o divisor saltarem. Fechadas ou por cima, mantêm a pedida.
    const shown = (side: keyof PanelWidths) => (canDock[side] && docked[side] ? bounds[side].width : requestedWidths[side])
    const next = { tree: shown('tree'), details: shown('details'), [panel]: width }
    setOwnWidths(next)
    onPanelWidthsChange?.(next)
  }
  /** Ao fechar o menu, o foco volta ao elemento de origem ou vai ao painel de propriedades. */
  const [menuFocus, setMenuFocus] = useState<{ readonly origin: 'canvas' | 'tree' | 'band'; readonly properties: boolean } | null>(null)
  const keyboardMenuAt = useRef(0)
  const workspaceRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const detailsRef = useRef<HTMLDivElement>(null)
  /** Estado mais recente, para o fechamento do menu (ver `restoreMenuFocus`). */
  const latest = useRef<{ menuFocus: typeof menuFocus; selectedId: string | null; menuOpen: boolean }>({ menuFocus: null, selectedId: null, menuOpen: false })

  // O que deixou de existir (exclusão, desfazer de uma criação) sai da seleção sem efeito colateral.
  const selection = liveSelection(rawSelection, (id) => elementsById.has(id))
  const selectedIds = useMemo(() => new Set(selection.ids), [selection.ids])
  const selectedElements = useMemo(
    () => selection.ids.map((id) => elementsById.get(id)).filter((element): element is LabElement => !!element),
    [selection.ids, elementsById],
  )
  const selectedId = selection.primary
  const selected = selectedId ? (elementsById.get(selectedId) ?? null) : null
  const placed = useMemo(() => placedOf(selectedElements), [selectedElements])
  /** Onde o nome do elemento selecionado é citado (expressões conhecidas); `null` sem nome. */
  const selectedReferences = useMemo(
    () => (selected?.name ? scanReferences(editor.tree, selected.name, new Set([selected.id])) : null),
    [selected, editor.tree],
  )
  /** O que as expressões do elemento selecionado citam (etapa 7). */
  const selectedOutgoing = useMemo(
    () => (selected && selected.category === 'control' ? outgoingReferences(editor.tree, selected.id) : null),
    [selected, editor.tree],
  )
  /** Ordem de navegação e do Shift + clique: controles por banda, como no desenho. */
  const order = useMemo(() => document.bands.flatMap((band) => band.elementIds), [document])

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

  // Conversão das unidades do DataWindow para a tela; o zoom fica fora dela.
  const scale = useMemo(() => unitScale(document.units), [document.units])
  const width = Math.max(toDisplayWidth(scale, document.contentWidth), MIN_WIDTH)
  const fitted = fitZoom(size.viewport - GUTTER - PAPER_MARGIN, width)
  const zoom = zoomChoice === 'fit' ? fitted : zoomChoice
  const canDock: Record<PanelId, boolean> = {
    tree: !size.workspace || size.workspace >= DOCK_TREE,
    details: !size.workspace || size.workspace >= DOCK_BOTH,
  }
  const isOpen = (panel: PanelId) => (canDock[panel] ? docked[panel] : floating === panel)
  // Só as laterais ao lado do desenho são redimensionáveis; as que abrem por cima têm largura fixa.
  const bounds = panelBounds(size.workspace, requestedWidths, {
    tree: canDock.tree && docked.tree,
    details: canDock.details && docked.details,
  })
  const bandHeights = useMemo(
    () => new Map(document.bands.map((band) => [band.id, bandHeight(band, elementsById)])),
    [document, elementsById],
  )

  const activeDiagnostic = activeDiagnosticId ? (linked.find((diagnostic) => diagnostic.id === activeDiagnosticId) ?? null) : null
  const newline = { crlf: '\r\n', lf: '\n', cr: '\r', mixed: null, none: null }[result.decoding.lineEndings.kind]

  useEffect(() => {
    if (!selectedId) return
    viewportRef.current?.querySelector(`[data-element-id="${selectedId}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [selectedId, revealToken])

  function select(id: string, origin: Origin, mode: SelectMode = 'replace', diagnosticId: string | null = null) {
    setSelection((current) => nextSelection(liveSelection(current, (item) => elementsById.has(item)), id, mode, order))
    setFocusedAttr(null)
    setActiveDiagnosticId(diagnosticId)
    if (origin === 'outside') setRevealToken((token) => token + 1)
    const home: Tab = viewing ? 'inspect' : 'properties'
    setTab((current) => (current === home || current === 'source' ? current : home))
  }

  function changeMode(next: WorkspaceMode) {
    if (next === mode) return
    setMode(next)
    // A ferramenta de criação nunca passa de um modo para o outro.
    setTool(null)
    setToolField(null)
    setStandardsOpen(false)
    setTab(next === 'view' ? 'inspect' : 'properties')
  }

  function goToBand(id: string) {
    viewportRef.current?.querySelector(`[data-band="${id.replace(/["\\]/g, '')}"]`)?.scrollIntoView?.({ block: 'start', inline: 'nearest' })
  }

  function showDiagnostic(diagnostic: LabDiagnostic) {
    if (diagnostic.elementId === null || !elementsById.has(diagnostic.elementId)) return
    select(diagnostic.elementId, 'outside', 'replace', diagnostic.id)
    setTab(viewing ? 'inspect' : 'properties')
    // Diagnóstico é informação técnica: o navegador entre eles fica no modo Avançado.
    if (!viewing) setPropertiesView('advanced')
  }

  function navigate(direction: 1 | -1) {
    const drawn = order.filter((id) => elementsById.get(id)?.geometry)
    const index = selectedId ? drawn.indexOf(selectedId) : -1
    const target = index >= 0 ? drawn[index + direction] : drawn[0]
    if (target) select(target, 'outside')
  }

  function togglePanel(panel: PanelId) {
    if (canDock[panel]) setDocked((current) => ({ ...current, [panel]: !current[panel] }))
    else setFloating((current) => (current === panel ? null : panel))
  }

  const closeOutput = useCallback(() => setOutput(null), [])

  function note(text: string, tone: StatusMessage['tone'] = 'success') {
    setMessage({ text, tone })
  }

  /** Toda alteração passa por aqui: uma operação lógica, uma entrada no histórico. */
  function run(label: string, op: Parameters<typeof editor.apply>[1], group: string | null = null): CommitResult {
    setActiveDiagnosticId(null)
    const outcome = editor.apply(label, op, group)
    if (outcome.ok) noticeOrClear(label, outcome)
    else note(`${label}: recusado, ${outcome.error}`, 'warning')
    return outcome
  }

  function noticeOrClear(label: string, outcome: Extract<CommitResult, { ok: true }>) {
    if (outcome.notice) note(`${label}: ${outcome.notice}`, 'warning')
    else setMessage(null)
  }

  function commitField(field: FieldModel, raw: string): CommitResult {
    if (!selected) return { ok: false, error: 'nenhum elemento selecionado' }
    setMessage(null)
    setActiveDiagnosticId(null)
    const label = `${field.label} de ${selected.name ?? selected.keyword}`
    const outcome = editor.commit(label, [{ ref: { itemKey: selected.id, attrIndex: field.attrIndex }, name: field.name, after: raw }])
    if (outcome.ok) noticeOrClear(label, outcome)
    return outcome
  }

  function insertAttr(name: string, raw: string): CommitResult {
    if (!selected) return { ok: false, error: 'nenhum elemento selecionado' }
    return run(`Incluir ${name} em ${selected.name ?? selected.keyword}`, (tree) => patchItems(tree, [selected.id], (item) => writeAttr(item, name, raw)))
  }

  function removeAddedAttr(name: string) {
    if (!selected) return
    run(`Retirar ${name} de ${selected.name ?? selected.keyword}`, (tree) => patchItems(tree, [selected.id], (item) => removeAttr(item, name)))
  }

  /** Mesmo valor em todos os selecionados; incluído onde falta. Tudo ou nada. */
  function applyBatch(field: BatchField, value: string): CommitResult {
    const raws = new Map<string, string>()
    for (const entry of field.entries) {
      const encoded = encodeBatch(field.entry, value, entry.raw)
      if (!encoded.ok) return { ok: false, error: encoded.error }
      raws.set(entry.element.id, encoded.raw)
    }
    return run(`${field.entry.label} em ${field.entries.length} elementos`, (tree) =>
      patchItems(tree, raws.keys(), (item) => writeAttr(item, field.entry.name, raws.get(item.key)!)),
    )
  }

  function applyGeometries(changes: ReadonlyMap<string, Geometry>, label: string, group: string | null = null) {
    if (changes.size === 0) return
    const subject = changes.size === 1 ? elementTitle(elementsById.get([...changes.keys()][0])!) : `${changes.size} controles`
    run(`${label} ${subject}`, (tree) => writeGeometries(tree, changes), group)
  }

  // ── Disponibilidade das ações (motivo quando indisponível) ──────────────────
  const alignProblem = layoutProblem('align', selectedElements, placed)
  const distributeProblem = layoutProblem('distribute', selectedElements, placed)
  const equalizeProblem = layoutProblem('equalize', selectedElements, placed)
  const itemsByKey = useMemo(() => new Map(editor.tree.items.map((item) => [item.key, item])), [editor.tree])
  const duplicateProblem = selectionProblem((element) => {
    const item = itemsByKey.get(element.id)
    return item ? duplicationProblem(item) : 'coluna da fonte de dados não é um controle'
  })
  const kindProblem = selectionProblem((element) => {
    const item = itemsByKey.get(element.id)
    return item ? removalProblem(item) : 'coluna da fonte de dados: a definição nunca é removida (RN-03)'
  })
  // Referências conhecidas: o que quebraria bloqueia; o que não pôde ser verificado pede confirmação.
  const impact = useMemo(
    () => (kindProblem ? null : removalImpact(editor.tree, selection.ids)),
    [kindProblem, editor.tree, selection.ids],
  )
  const removeProblem = kindProblem ?? impact?.blocked ?? null
  const templates = useMemo(
    () => Object.fromEntries(CREATABLE.map((def) => [def.kind, pickTemplate(document.elements, def.kind)])) as Record<CreateKind, TemplatePick>,
    [document],
  )
  const fields = useMemo(() => dataFields(document), [document])
  // Column para um campo: copia um objeto visual do próprio campo, se houver (etapa 7).
  const fieldProblem = (field: DataField): string | null => {
    const template = pickColumnTemplate(document.elements, field.id)
    if (!template.ok) return template.reason
    return columnCreationProblem(editor.tree, field.index)
  }
  const metrics = useMemo(() => metricsOf((axis, px) => (axis === 'x' ? fromDisplayX(scale, px) : fromDisplayY(scale, px))), [scale])
  const toolFieldName = toolField !== null ? (fields[toolField - 1]?.name ?? `campo ${toolField}`) : null
  const toolPick: TemplatePick | null = !tool
    ? null
    : tool === 'column' && toolField !== null && fields[toolField - 1]
      ? pickColumnTemplate(document.elements, fields[toolField - 1].id)
      : templates[tool]

  function selectionProblem(check: (element: LabElement) => string | null): string | null {
    if (selectedElements.length === 0) return 'selecione um ou mais controles'
    for (const element of selectedElements) {
      const problem = check(element)
      if (problem) return problem
    }
    return null
  }

  function alignSelection(edge: AlignEdge, label: string) {
    if (alignProblem || !selectedId) return
    applyGeometries(align(placed, edge, selectedId), label)
  }

  function distributeSelection(axis: Axis, label: string) {
    if (distributeProblem) return
    applyGeometries(distribute(placed, axis), label)
  }

  function equalizeSelection(dimension: Dimension, label: string) {
    if (equalizeProblem || !selectedId) return
    applyGeometries(equalize(placed, dimension, selectedId), label)
  }

  function duplicateSelection() {
    if (duplicateProblem) {
      note(`Duplicar indisponível: ${duplicateProblem}`, 'warning')
      return
    }
    // Na ordem do arquivo: é a ordem em que `duplicateControls` cria as identidades.
    const sourceKeys = editor.tree.items.filter((item) => selectedIds.has(item.key)).map((item) => item.key)
    const fresh = editor.peekKeys(sourceKeys.length)
    const dx = fromDisplayX(scale, DUPLICATE_OFFSET)
    const dy = fromDisplayY(scale, DUPLICATE_OFFSET)
    const count = sourceKeys.length
    const outcome = run(`Duplicar ${count === 1 ? elementTitle(selectedElements[0]) : `${count} controles`}`, (tree, mint) =>
      duplicateControls(tree, sourceKeys, mint, dx, dy),
    )
    if (!outcome.ok) return
    setSelection({ ids: fresh, primary: fresh.at(-1) ?? null, anchor: fresh.at(-1) ?? null })
    note(count === 1 ? 'Cópia criada com identidade e nome próprios' : `${count} cópias criadas com identidades e nomes próprios`)
  }

  function requestRemove() {
    if (removeProblem) {
      note(`Excluir indisponível: ${removeProblem}`, 'warning')
      return
    }
    const warnings = impact?.warnings ?? []
    if (selection.ids.length > 1 || warnings.length > 0) setConfirmRemove({ ids: selection.ids, warnings })
    else removeSelection(selection.ids)
  }

  function removeSelection(ids: readonly string[]) {
    setConfirmRemove(null)
    // O controle com foco vai sumir: o foco fica na área de desenho, e os atalhos (Ctrl+Z) continuam valendo.
    const active = globalThis.document.activeElement
    if (ids.some((id) => active?.closest(`[data-element-id="${id}"], [data-tree-id="${id}"]`))) {
      viewportRef.current?.focus({ preventScroll: true })
    }
    const outcome = run(`Excluir ${ids.length === 1 ? elementTitle(elementsById.get(ids[0])!) : `${ids.length} controles`}`, (tree) => removeItems(tree, ids))
    if (outcome.ok) {
      setSelection(EMPTY_SELECTION)
      note(ids.length === 1 ? 'Controle excluído (Ctrl+Z desfaz)' : `${ids.length} controles excluídos (Ctrl+Z desfaz)`)
    }
  }

  function chooseTool(kind: CreateKind | null, field: number | null = null) {
    setTool(kind)
    setToolField(kind === 'column' ? field : null)
    if (kind !== 'column' || field !== standardInsert) setStandardInsert(null)
  }

  // ── Padrões de DataWindow ────────────────────────────────────────────────────
  /** Recomendações escolhidas: uma operação do histórico, conferida como a exportação. */
  function applyStandards(changes: readonly PlannedChange[], label: string): CommitResult {
    // A troca de estilo recria a Column com identidade nova: a mesma operação, com as identidades
    // que o editor dará, diz qual instrução passa a ser a Column selecionada.
    const keys = editor.peekKeys(ordered(changes).length)
    let next = 0
    let reselect: string | null = null
    if (selected?.control === 'column' && selected.name) {
      try {
        const preview = applyChanges(editor.tree, changes, () => keys[next++], result.original.tree)
        reselect = preview.items.find((item) => item.keyword.toLowerCase() === 'column' && nameOf(item)?.toLowerCase() === selected.name!.toLowerCase())?.key ?? null
      } catch {
        reselect = null
      }
    }
    const outcome = run(label, (tree, mint) => applyChanges(tree, changes, mint, result.original.tree))
    if (outcome.ok && reselect && reselect !== selected?.id) setSelection(single(reselect))
    return outcome
  }

  function armStandardInsert(fieldIndex: number) {
    chooseTool('column', fieldIndex)
    setStandardInsert(fieldIndex)
    // A posição é escolhida no desenho: a janela sai da frente e reabre como estava pelo botão Padrões.
    setStandardsOpen(false)
    note('Clique no desenho para posicionar a Column; ela nasce com o padrão do perfil')
  }

  function openStandards(columnName: string | null) {
    setStandardsScope(columnName)
    // Marcações, filtros e item em detalhe continuam; o aviso da última aplicação não.
    setStandardsView((current) => ({ ...current, outcome: null }))
    setStandardsOpen(true)
  }

  /** Geometria de referência do modelo: a do controle do arquivo ou o tamanho padrão do sintético. */
  function baseGeometry(pick: Extract<TemplatePick, { ok: true }>, kind: CreateKind): Geometry | null {
    if (pick.source === 'document') return pick.element.geometry
    const [w, h] = SYNTHETIC_SIZE[kind]
    if (kind === 'line') return { kind: 'line', x1: 0, y1: 0, x2: Math.round(fromDisplayX(scale, w)), y2: 0 }
    return { kind: 'box', x: 0, y: 0, width: Math.max(1, Math.round(fromDisplayX(scale, w))), height: Math.max(1, Math.round(fromDisplayY(scale, h))) }
  }

  function templateSpec(pick: Extract<TemplatePick, { ok: true }>) {
    return pick.source === 'document'
      ? { templateKey: pick.element.id, synthetic: null }
      : { templateKey: '', synthetic: syntheticItem(pick.kind, metrics, 'modelo-sintetico') }
  }

  /** `fieldIndex`: campo da Column; padrão, o da ferramenta ativa. O menu contextual informa o seu. */
  function create(kind: CreateKind, bandId: string, shape: CreateShape, columnField: number | null = toolField) {
    const fieldIndex = kind === 'column' ? columnField : null
    const field = fieldIndex !== null ? fields[fieldIndex - 1] : undefined
    const pick = kind === 'column' && field ? pickColumnTemplate(document.elements, field.id) : templates[kind]
    if (!pick.ok) return
    const base = baseGeometry(pick, kind)
    if (!base) return
    const geometry = shapeGeometry(base, shape)
    chooseTool(null)
    // Compute (expressão) e Bitmap sintético (arquivo): o valor é pedido antes; nada entra no documento sem ele.
    if (kind === 'compute' || (kind === 'bitmap' && pick.source === 'synthetic')) {
      setPendingError(null)
      setPending({ request: kind === 'compute' ? 'expression' : 'filename', kind, pick, band: bandId, geometry })
      return
    }
    if (kind === 'column' && fieldIndex === null) return
    commitCreate(kind, pick, bandId, geometry, { fieldIndex })
  }

  /** Cria o controle numa operação; devolve o motivo da recusa, ou `null`. */
  function commitCreate(
    kind: CreateKind,
    pick: Extract<TemplatePick, { ok: true }>,
    band: string,
    geometry: Geometry,
    extra: { fieldIndex?: number | null; expression?: string | null; filename?: string | null },
  ): string | null {
    const label = createDef(kind).label
    const [key] = editor.peekKeys(1)
    const fieldName = extra.fieldIndex ? (fields[extra.fieldIndex - 1]?.name ?? '') : ''
    const repeated = kind === 'column' && extra.fieldIndex ? (fields[extra.fieldIndex - 1]?.usages.length ?? 0) > 0 : false
    // Nova Column com padrão: a inserção e o padrão formam uma só operação (um Ctrl+Z).
    const standard = kind === 'column' && extra.fieldIndex != null && extra.fieldIndex === standardInsert
    const historyLabel = kind === 'column' ? `Inserir Column ${fieldName}${standard ? ' com padrão' : ''}`.trim() : `Criar ${label}`
    const spec = { ...templateSpec(pick), band, geometry, text: createDef(kind).initialText, ...extra }
    // Se o padrão for recusado no conjunto, a Column entra sem ele (e o aviso diz isso): a inserção não se perde.
    let degraded = false
    const outcome = (pending ? editor.apply : run)(historyLabel, (tree, mint) => {
      const createdKey = mint()
      const created = createControl(tree, spec, createdKey)
      if (!standard) return created
      try {
        return standardizeNewColumn(created, createdKey, standards.profile, standards.decisions, result.original.tree, mint)
      } catch {
        degraded = true
        return created
      }
    })
    if (!outcome.ok) return outcome.error
    if (pick.source === 'synthetic') setSyntheticKeys((current) => new Set([...current, key]))
    setSelection(single(key))
    setTab('properties')
    if (standard) {
      setStandardInsert(null)
      setStandardsScope(null)
      if (degraded) {
        note('Column inserida sem o padrão: o conjunto de alterações foi recusado; revise em Padrões', 'warning')
        return null
      }
      note('Column inserida com o padrão do perfil numa única operação (Ctrl+Z desfaz); revise em Padrões')
      return null
    }
    const source = pick.source === 'document' ? `${elementTitle(pick.element)} (modelo do próprio arquivo)` : 'modelo sintético da ferramenta'
    if (kind === 'column') {
      note(
        repeated
          ? `Outro objeto visual do campo criado a partir de ${source}, com nome próprio; table(...) não mudou`
          : `Column criada para o campo, a partir de ${source}; table(...) não mudou`,
      )
    } else if (kind === 'compute') note(`Compute criado a partir de ${source}; a expressão foi gravada como texto, sem avaliação`)
    else note(`${label} criado a partir de ${source}`)
    return null
  }

  function confirmPending(value: string) {
    if (!pending) return
    const extra = pending.request === 'expression' ? { expression: value } : { filename: value }
    const problem = commitCreate(pending.kind, pending.pick, pending.band, pending.geometry, extra)
    if (problem) {
      setPendingError(`Recusado: ${problem}`)
      return
    }
    setPending(null)
  }

  // ── Mudar de banda (etapa 7) ─────────────────────────────────────────────────
  const bandOptions = useMemo(() => document.bands.map((band) => ({ id: band.id, label: band.label })), [document])
  const bandProblem = selectionProblem((element) => {
    const item = itemsByKey.get(element.id)
    if (!item) return 'coluna da fonte de dados não é um controle'
    return bandMoveProblem(editor.tree, item, element.band ?? '')
  })
  const commonBand = new Set(selectedElements.map((element) => element.band?.toLowerCase() ?? null))
  const currentBand = commonBand.size === 1 ? [...commonBand][0] : null

  /** Grava banda e posição na banda nova; uma entrada do histórico. */
  function applyBandMove(changes: ReadonlyMap<string, Geometry>, bandId: string) {
    const moves = new Map<string, BandMove>([...changes].map(([id, geometry]) => [id, { band: bandId, geometry }]))
    if (moves.size === 0) return
    const label = bandOptions.find((band) => band.id === bandId)?.label ?? bandId
    const subject = moves.size === 1 ? elementTitle(elementsById.get([...moves.keys()][0])!) : `${moves.size} controles`
    const outcome = run(`Mudar ${subject} para ${label}`, (tree) => moveToBand(tree, moves))
    if (outcome.ok && !outcome.notice) note(`${subject} na banda ${label}: nome, identidade e referências preservados (Ctrl+Z desfaz)`)
  }

  /** Pelo painel: mantém X e Y, encaixando cada grupo de origem dentro da banda de destino. */
  function moveSelectionToBand(bandId: string) {
    if (bandProblem) {
      note(`Mudar de banda indisponível: ${bandProblem}`, 'warning')
      return
    }
    // O Detail não empurra os controles para cima: cresce para acomodá-los (`band-fit.ts`).
    const height = bandId === GROWABLE_BAND ? Infinity : (bandHeights.get(bandId) ?? 0)
    const changes = new Map<string, Geometry>()
    const bySource = new Map<string, typeof placed>()
    for (const item of placed) bySource.set(item.band, [...(bySource.get(item.band) ?? []), item])
    for (const [source, items] of bySource) {
      if (source === bandId) continue
      for (const [id, geometry] of relocate(items, 0, 0, height)) changes.set(id, geometry)
    }
    applyBandMove(changes, bandId)
  }

  function nudge(event: KeyboardEvent, direction: readonly [number, number]) {
    const movable = placed.filter((item) => isMovable(elementsById.get(item.id)!))
    const px = event.shiftKey ? LARGE_STEP : SMALL_STEP
    const dx = direction[0] * nativeStep(scale, 'x', px)
    const dy = direction[1] * nativeStep(scale, 'y', px)
    if (event.ctrlKey || event.metaKey) {
      applyGeometries(resizeAll(movable, 'se', dx, dy), 'Redimensionar pelo teclado', `resize-${nudgeToken}`)
    } else {
      const [cx, cy] = clampDelta(movable, dx, dy, bandHeights)
      applyGeometries(moveAll(movable, cx, cy), 'Mover pelo teclado', `move-${nudgeToken}`)
    }
  }

  function download(bytes: Uint8Array, fileName: string) {
    downloadBytes(bytes, fileName)
    editor.markExported()
    setExporting(null)
    note(`Exportado como ${fileName}`)
  }

  function onKeyDown(event: KeyboardEvent) {
    const target = event.target as HTMLElement
    // Eventos de diálogos e do menu contextual (portal) também sobem até aqui: enquanto estão
    // abertos, as teclas são deles (Esc fecha o menu sem mudar a seleção).
    if (target.closest('[role="dialog"], [role="menu"]')) return
    // Campos de texto mantêm o menu nativo e os atalhos do navegador.
    const typing = target.closest('input, textarea, select, [contenteditable="true"]') !== null
    if (typing) return
    const inCanvas = viewportRef.current?.contains(target) ?? false
    const inTree = target.closest('nav[aria-label="Estrutura do DataWindow"]') !== null

    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      if (openKeyboardMenu(target, inCanvas, inTree)) event.preventDefault()
      return
    }
    const command = (event.ctrlKey || event.metaKey) && !event.altKey
    const key = event.key.toLowerCase()

    if (viewing) {
      // Visualizar: só navegação; nada altera o documento.
      const plain = !event.altKey && !event.ctrlKey && !event.metaKey
      if (plain && inCanvas && (event.key === 'PageDown' || event.key === 'PageUp' || ARROWS[event.key])) {
        event.preventDefault()
        const step = ARROWS[event.key]
        navigate(event.key === 'PageDown' || (step && step[0] + step[1] > 0) ? 1 : -1)
      } else if (event.key === 'Escape') setSelection(EMPTY_SELECTION)
      return
    }

    if (command && key === 'z' && !event.shiftKey) {
      event.preventDefault()
      editor.undo()
      return
    }
    if (command && (key === 'y' || (key === 'z' && event.shiftKey))) {
      event.preventDefault()
      editor.redo()
      return
    }
    if (command && key === 'd' && (inCanvas || inTree)) {
      event.preventDefault()
      duplicateSelection()
      return
    }
    if (event.key === 'Delete' && !command && (inCanvas || inTree)) {
      event.preventDefault()
      requestRemove()
      return
    }
    if (inCanvas && (event.key === 'PageDown' || event.key === 'PageUp')) {
      event.preventDefault()
      navigate(event.key === 'PageDown' ? 1 : -1)
      return
    }
    const direction = ARROWS[event.key]
    if (direction && inCanvas && !event.altKey) {
      event.preventDefault()
      if (placed.length > 0) nudge(event, direction)
      else if (!command && !event.shiftKey) navigate(direction[0] + direction[1] > 0 ? 1 : -1)
      return
    }
    if (event.key === 'Escape') {
      if (floating) setFloating(null)
      else if (tool) chooseTool(null)
      else if (selection.ids.length > 1 && selectedId) setSelection(single(selectedId))
      else setSelection(EMPTY_SELECTION)
    }
  }

  /** O menu já foi aberto pela tecla: o `contextmenu` que o navegador gera em seguida é ignorado. */
  function skipKeyboardContextMenu(event: MouseEvent<HTMLDivElement>) {
    const opened = keyboardMenuAt.current
    keyboardMenuAt.current = 0
    if (opened && Date.now() - opened < KEYBOARD_MENU_WINDOW && hasOwnMenu(event.target as Element)) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  /** Encerra o grupo de Undo do movimento pelo teclado: a próxima seta abre uma entrada nova. */
  function endNudge() {
    setNudgeToken((token) => token + 1)
  }

  function onKeyUp(event: KeyboardEvent) {
    if (ARROWS[event.key]) endNudge()
  }

  // ── Menu contextual ──────────────────────────────────────────────────────────

  /**
   * Botão direito num elemento (desenho ou árvore). Fora da seleção: ele passa a ser a seleção.
   * Já na seleção: a seleção inteira é preservada e o menu vale para o conjunto.
   */
  function openElementMenu(id: string, origin: 'canvas' | 'tree', point: { readonly x: number; readonly y: number }) {
    if (!elementsById.has(id)) return
    chooseTool(null)
    if (!selectedIds.has(id)) select(id, origin === 'tree' ? 'outside' : 'canvas')
    setMenuFocus({ origin, properties: false })
    setMenu({ target: { kind: 'selection', origin }, x: point.x, y: point.y })
  }

  /** Botão direito no ponto vazio de uma banda: a seleção é limpa e o menu oferece criar ali. */
  function openCanvasMenu(target: CanvasContextTarget, point: { readonly x: number; readonly y: number }) {
    if (target.kind === 'element') {
      openElementMenu(target.id, 'canvas', point)
      return
    }
    chooseTool(null)
    setSelection(EMPTY_SELECTION)
    setMenuFocus({ origin: 'band', properties: false })
    setMenu({ target, x: point.x, y: point.y })
  }

  /** Tecla de menu ou Shift+F10 sobre um controle ou item da árvore com foco; `false` = nada a abrir. */
  function openKeyboardMenu(target: HTMLElement, inCanvas: boolean, inTree: boolean): boolean {
    const item = inTree ? target.closest<HTMLElement>('[data-tree-id]') : inCanvas ? target.closest<HTMLElement>('[data-element-id]') : null
    let id = item ? (inTree ? item.dataset.treeId : item.dataset.elementId) : undefined
    let anchor = item
    // Na área de desenho sem controle com foco: o menu da seleção atual, junto à referência.
    if (!id && inCanvas && selectedId) {
      id = selectedId
      anchor = viewportRef.current?.querySelector<HTMLElement>(`[data-element-id="${selectedId}"]`) ?? null
    }
    if (!id) return false
    keyboardMenuAt.current = Date.now()
    const rect = anchor?.getBoundingClientRect()
    openElementMenu(id, inTree ? 'tree' : 'canvas', { x: (rect?.left ?? 0) + Math.min(rect?.width ?? 0, 12), y: rect?.bottom ?? 0 })
    return true
  }

  /** Abre o painel de detalhes na aba de propriedades, no modo (Simples ou Avançado) já escolhido. */
  function openProperties() {
    if (!isOpen('details')) togglePanel('details')
    setTab(viewing ? 'inspect' : 'properties')
    setMenuFocus((current) => current && { ...current, properties: true })
  }

  function openSource() {
    if (!isOpen('details')) togglePanel('details')
    setTab('source')
    setMenuFocus((current) => current && { ...current, properties: true })
  }

  function locate(id: string) {
    const element = elementsById.get(id)
    if (element?.category === 'band') {
      const band = document.bands.find((item) => item.sourceId === id)
      if (band) goToBand(band.id)
      return
    }
    viewportRef.current?.querySelector(`[data-element-id="${id}"]`)?.scrollIntoView?.({ block: 'center', inline: 'center' })
  }

  /**
   * Foco depois de fechar: painel de propriedades, ou o elemento de origem pela referência atual
   * da seleção (a ação pode tê-la mudado, como ao duplicar). O Radix chama `onClosed` com as props
   * do último render em que o menu estava aberto (antes da ação): o estado vem de `latest`.
   */
  function restoreMenuFocus() {
    const back = latest.current.menuFocus
    // Outro menu já abriu (botão direito em outro alvo com este aberto): o foco é dele.
    if (latest.current.menuOpen || !back) return
    setMenuFocus(null)
    setTimeout(() => {
      const doc = globalThis.document
      // Um diálogo aberto pela ação (confirmação, expressão do Compute) ou outro menu ficam com o foco.
      if (doc.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"]')) return
      // Fechado por clique fora num campo ou botão: o foco fica onde o usuário o pôs.
      const active = doc.activeElement
      if (active && active !== doc.body && !active.closest('[data-context-menu]')) return
      if (back.properties && detailsRef.current) {
        detailsRef.current.focus({ preventScroll: true })
        return
      }
      const primary = latest.current.selectedId
      const selector = primary ? (back.origin === 'tree' ? `[data-tree-id="${primary}"]` : `[data-element-id="${primary}"]`) : null
      const element = selector ? doc.querySelector<HTMLElement>(selector) : null
      ;(element ?? viewportRef.current)?.focus({ preventScroll: true })
    }, 0)
  }

  const fromToolbar = (action: ToolbarAction, extra: Partial<ContextAction> = {}): ContextAction => ({
    kind: 'action',
    id: action.id,
    label: action.label,
    icon: action.icon,
    shortcut: action.shortcut,
    unavailable: action.unavailable,
    ...extra,
  })

  /**
   * Entradas do menu a partir do estado atual (só dados; `runMenuAction` executa). Os itens da
   * barra entram com o mesmo id, rótulo, atalho e motivo de indisponibilidade. Modo Simples: ações
   * do dia a dia; Avançado: também as técnicas (origem no SRD, diagnósticos).
   */
  const menuState = (open: OpenMenu): ContextMenuState | null => {
    const advanced = viewing ? technicalTree : propertiesView === 'advanced'
    const entries: ContextEntry[] = []
    const separator = (id: string) => {
      if (entries.length > 0 && entries.at(-1)!.kind !== 'separator') entries.push({ kind: 'separator', id })
    }
    if (open.target.kind === 'band') {
      const target = open.target
      const band = document.bands.find((item) => item.id === target.bandId)
      if (!band) return null
      if (!viewing) {
        const createItem = (kind: CreateKind): ContextAction => {
          const pick = templates[kind]
          // Compute (expressão) e Bitmap sintético (arquivo) pedem o valor antes de criar.
          const asks = kind === 'compute' || (kind === 'bitmap' && pick.ok && pick.source === 'synthetic')
          return {
            kind: 'action',
            id: `create:${kind}`,
            label: `Criar ${createDef(kind).label}${asks ? '…' : ''}`,
            icon: CREATE_ICONS[kind],
            unavailable: pick.ok ? null : pick.reason,
          }
        }
        const byPalette = (group: PaletteGroup) => CREATABLE.filter((def) => def.palette === group && def.kind !== 'column').map((def) => createItem(def.kind))
        entries.push(...byPalette('data'))
        entries.push({
          kind: 'submenu',
          id: 'create-column',
          label: 'Inserir Column',
          icon: CREATE_ICONS.column,
          unavailable: fields.length === 0 ? 'o documento não tem campos em table(...)' : null,
          items: fields.map((field) => ({
            kind: 'action',
            id: `create-column:${field.index}`,
            label: field.name ?? `campo ${field.index}`,
            unavailable: fieldProblem(field),
          })),
        })
        entries.push({ kind: 'submenu', id: 'create-shape', label: 'Criar forma', icon: Shapes, items: byPalette('shape') })
        entries.push({ kind: 'submenu', id: 'create-control', label: 'Criar controle', icon: LayoutGrid, items: byPalette('control') })
        separator('sep-band')
      }
      entries.push({
        kind: 'action',
        id: 'select-band',
        label: 'Selecionar banda',
        icon: MousePointer2,
        unavailable: band.sourceId && elementsById.has(band.sourceId) ? null : 'a banda não tem instrução própria no SRD',
      })
      return { x: open.x, y: open.y, title: `Banda ${band.label}`, entries }
    }

    if (selectedElements.length === 0 || !selected) return null
    const multiple = selectedElements.length > 1
    const controls = selectedElements.every((element) => element.category === 'control')
    entries.push({
      kind: 'action',
      id: 'properties',
      label: viewing ? 'Ver propriedades' : multiple ? 'Editar propriedades em lote' : 'Editar propriedades',
      icon: SlidersHorizontal,
    })
    if (open.target.origin === 'tree' && !multiple && (selected.geometry || selected.category === 'band')) {
      entries.push({ kind: 'action', id: 'locate', label: 'Localizar no desenho', icon: LocateFixed })
    }
    if (!viewing && controls) {
      separator('sep-edit')
      entries.push(fromToolbar(manageActions[0], { label: multiple ? 'Duplicar seleção' : 'Duplicar' }))
      const targets = bandOptions.filter((band) => band.id.toLowerCase() !== currentBand)
      entries.push({
        kind: 'submenu',
        id: 'move-band',
        label: 'Mover para banda',
        icon: MoveVertical,
        unavailable: bandProblem ?? (targets.length === 0 ? 'o documento não tem outra banda' : null),
        items: targets.map((band) => ({ kind: 'action', id: `move-band:${band.id}`, label: band.label })),
      })
      if (multiple) {
        separator('sep-layout')
        entries.push({ kind: 'submenu', id: 'align', label: 'Alinhar', icon: AlignStartVertical, unavailable: alignProblem, items: alignActions.map((action) => fromToolbar(action)) })
        entries.push({
          kind: 'submenu',
          id: 'spacing',
          label: 'Distribuir e igualar',
          icon: AlignHorizontalDistributeCenter,
          items: [...distributeActions, ...equalizeActions].map((action) => fromToolbar(action)),
        })
      }
    }
    if (!viewing && !multiple && selected.control === 'column' && selected.name) {
      separator('sep-standards')
      entries.push({ kind: 'action', id: 'standards-column', label: 'Aplicar padrão à Column', icon: ListChecks })
    }
    if (advanced && !multiple) {
      separator('sep-technical')
      entries.push({ kind: 'action', id: 'source', label: 'Ver origem no SRD', icon: FileCode2 })
      const count = byElement.get(selected.id)?.length ?? 0
      if (count > 0) entries.push({ kind: 'action', id: 'diagnostics', label: `Ver diagnósticos (${count})`, icon: TriangleAlert })
    }
    if (!viewing && controls) {
      separator('sep-remove')
      entries.push(fromToolbar(manageActions[1], { label: multiple ? 'Excluir seleção' : 'Excluir', destructive: true }))
    }
    const title = multiple ? `${selectedElements.length} elementos selecionados` : elementTitle(selected)
    return { x: open.x, y: open.y, title, entries }
  }

  /** Executa o item escolhido: sempre uma função que já existe (barra, painel, criação). */
  function runMenuAction(id: string) {
    const toolbar = [...manageActions, ...alignActions, ...distributeActions, ...equalizeActions].find((action) => action.id === id)
    if (toolbar) {
      if (!toolbar.unavailable) toolbar.onClick()
      return
    }
    const [command, argument] = id.split(/:(.*)/s)
    const target = menu?.target
    switch (command) {
      case 'properties':
        openProperties()
        return
      case 'locate':
        if (selectedId) locate(selectedId)
        return
      case 'source':
        openSource()
        return
      case 'diagnostics': {
        const first = selected ? byElement.get(selected.id)?.[0] : undefined
        if (first) {
          showDiagnostic(first)
          openProperties()
        }
        return
      }
      case 'move-band':
        moveSelectionToBand(argument)
        return
      case 'standards-column':
        if (selected?.control === 'column' && selected.name) openStandards(selected.name)
        return
      case 'select-band': {
        const band = target?.kind === 'band' ? document.bands.find((item) => item.id === target.bandId) : undefined
        if (band?.sourceId && elementsById.has(band.sourceId)) select(band.sourceId, 'outside')
        return
      }
      case 'create':
      case 'create-column': {
        if (target?.kind !== 'band') return
        const shape: CreateShape = { x: target.x, y: target.y, x2: null, y2: null }
        // As propriedades abrem com o controle criado (`commitCreate`); aqui só o painel fica visível.
        if (!isOpen('details')) togglePanel('details')
        if (command === 'create') create(argument as CreateKind, target.bandId, shape, null)
        else create('column', target.bandId, shape, Number(argument))
      }
    }
  }

  // ── Barra de layout ──────────────────────────────────────────────────────────
  const selectAction: ToolbarAction = {
    id: 'tool-select',
    label: 'Selecionar',
    icon: MousePointer2,
    unavailable: null,
    pressed: tool === null,
    shortcut: 'Esc',
    onClick: () => chooseTool(null),
  }
  // Paleta por categoria; Column é escolhida pelo campo, no painel de campos.
  const paletteGroups: ToolbarAction[][] = PALETTE_ORDER.map((group) =>
    CREATABLE.filter((def) => def.palette === group).map((def) => {
      const pick = templates[def.kind]
      if (def.kind === 'column') {
        return {
          id: 'tool-column',
          label: 'Inserir Column',
          icon: CREATE_ICONS.column,
          // A disponibilidade real é por campo (modelo do próprio campo ou geral), na lista de campos.
          unavailable: fields.length === 0 ? 'o documento não tem campos em table(...)' : null,
          pressed: tool === 'column',
          onClick: () => {
            setLeftTab('fields')
            if (!isOpen('tree')) togglePanel('tree')
            note('Escolha o campo na lista de campos da fonte de dados')
          },
        }
      }
      return {
        id: `tool-${def.kind}`,
        label: `Criar ${def.label}`,
        icon: CREATE_ICONS[def.kind],
        unavailable: pick.ok ? null : pick.reason,
        pressed: tool === def.kind,
        onClick: () => chooseTool(tool === def.kind ? null : def.kind),
      }
    }),
  )
  const manageActions: ToolbarAction[] = [
    { id: 'duplicate', label: 'Duplicar', icon: CopyPlus, unavailable: duplicateProblem, shortcut: 'Ctrl+D', onClick: duplicateSelection },
    { id: 'remove', label: 'Excluir', icon: Trash2, unavailable: removeProblem, shortcut: 'Delete', onClick: requestRemove },
  ]
  const alignActions: ToolbarAction[] = ALIGN_ACTIONS.map(({ edge, label, icon }) => ({
    id: `align-${edge}`,
    label,
    icon,
    unavailable: alignProblem,
    onClick: () => alignSelection(edge, label),
  }))
  const distributeActions: ToolbarAction[] = [
    { id: 'distribute-h', label: 'Distribuir horizontalmente', icon: AlignHorizontalDistributeCenter, unavailable: distributeProblem, onClick: () => distributeSelection('horizontal', 'Distribuir horizontalmente') },
    { id: 'distribute-v', label: 'Distribuir verticalmente', icon: AlignVerticalDistributeCenter, unavailable: distributeProblem, onClick: () => distributeSelection('vertical', 'Distribuir verticalmente') },
  ]
  const equalizeActions: ToolbarAction[] = [
    { id: 'equal-width', label: 'Igualar largura', icon: StretchHorizontal, unavailable: equalizeProblem, onClick: () => equalizeSelection('width', 'Igualar largura') },
    { id: 'equal-height', label: 'Igualar altura', icon: StretchVertical, unavailable: equalizeProblem, onClick: () => equalizeSelection('height', 'Igualar altura') },
  ]
  const summary =
    selectedElements.length === 0
      ? 'Nenhum elemento selecionado'
      : selectedElements.length === 1
        ? elementTitle(selectedElements[0])
        : `${selectedElements.length} selecionados · referência: ${selected ? elementTitle(selected) : '—'}`

  // Visualizar: o nível técnico é o da árvore ("itens técnicos"); Editar: o seletor Simples/Avançado.
  const technical = viewing ? technicalTree : propertiesView === 'advanced'
  const diagnosticsCount = document.diagnostics.length
  const allTabs: readonly TabDef[] = viewing
    ? [
        { id: 'inspect', label: 'Propriedades' },
        { id: 'document', label: 'Documento' },
        { id: 'source', label: 'Origem no SRD', secondary: true },
        { id: 'diagnostics', label: 'Diagnósticos', count: diagnosticsCount, secondary: true },
      ]
    : [
        { id: 'properties', label: 'Propriedades' },
        { id: 'changes', label: 'Alterações', count: editor.changes, secondary: true },
        { id: 'source', label: 'Origem no SRD', secondary: true },
        { id: 'diagnostics', label: 'Diagnósticos', count: diagnosticsCount, secondary: true },
        { id: 'file', label: 'Arquivo', secondary: true },
      ]
  const tabLabel = (item: TabDef) => (item.count === undefined ? item.label : `${item.label} (${item.count})`)
  const activeTab = allTabs.some((item) => item.id === tab) ? tab : allTabs[0].id
  const moreTabs = technical ? [] : allTabs.filter((item) => item.secondary)
  // Aba aberta pelo "Mais" aparece na barra enquanto estiver ativa, com o contador.
  const tabs = allTabs.filter((item) => technical || !item.secondary || item.id === activeTab)
  useEffect(() => {
    latest.current = { menuFocus, selectedId, menuOpen: menu !== null }
  }, [menuFocus, selectedId, menu])
  const coverage = documentCoverage(document)
  const limited = coverage.lines.filter((line) => line.entry.visual === 'partial' || line.entry.visual === 'none' || line.notDrawn > 0)
  const paperProps = { document, elementsById, width, scale }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={endNudge}
      onPointerDown={endNudge}
      onContextMenuCapture={skipKeyboardContextMenu}
    >
      <DocumentBar
        fileName={result.file.name}
        status={editor.status}
        canClose
        onOpen={onOpen}
        onClose={onClose}
        onHelp={onHelp}
        onAbout={onAbout}
        onExport={() => setExporting(editor.exportFile())}
        mode={mode}
        onModeChange={changeMode}
        onPresent={() => setOutput('present')}
        onImage={() => setOutput('image')}
        onPrint={() => setOutput('print')}
      />
      <EditorToolbar
        readOnly={viewing}
        bands={document.bands}
        onGoToBand={goToBand}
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
      {!viewing && (
        <LayoutToolbar
          groups={[[selectAction], ...paletteGroups, manageActions, alignActions, distributeActions, equalizeActions]}
          summary={summary}
          onUnavailable={(action) => note(`${action.label} indisponível: ${action.unavailable}`, 'warning')}
        />
      )}

      <div ref={workspaceRef} className="relative flex min-h-0 flex-1">
        {isOpen('tree') && (
          <Panel id="editor-structure-panel" title="Estrutura" side="left" floating={!canDock.tree} width={bounds.tree.width} onClose={() => setFloating(null)}>
            <div role="tablist" aria-label="Painel lateral" className="flex shrink-0 gap-0.5 border-b p-1.5">
              {(
                [
                  { id: 'tree', label: 'Bandas e controles' },
                  { id: 'fields', label: `Campos de dados (${fields.length})` },
                ] as const
              )
                // Visualizar: a aba Campos só serve para inserir no layout.
                .filter((item) => !viewing || item.id === 'tree')
                .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={shownLeftTab === item.id}
                  onClick={() => setLeftTab(item.id)}
                  className={cn(
                    'focus-ring rounded px-2 py-1 text-xs font-medium transition-colors coarse:py-2.5',
                    shownLeftTab === item.id ? 'bg-accent/15 text-ink' : 'text-ink-muted hover:bg-raised hover:text-ink',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {shownLeftTab === 'tree' ? (
              <StructureTree
                document={document}
                elementsById={elementsById}
                selectedIds={selectedIds}
                selectedId={selectedId}
                revealToken={revealToken}
                warned={warned}
                technical={technicalTree}
                onTechnicalChange={setTechnicalTree}
                onSelect={(id, mode) => select(id, 'outside', mode)}
                onContextMenu={(id, point) => openElementMenu(id, 'tree', point)}
              />
            ) : (
              <FieldsPanel
                technical={technicalTree}
                fields={fields}
                elementsById={elementsById}
                insertProblem={fieldProblem}
                activeIndex={tool === 'column' ? toolField : null}
                selectedId={selectedId}
                onInsert={(field) => chooseTool(tool === 'column' && toolField === field.index ? null : 'column', field.index)}
                onSelect={(id) => select(id, 'outside')}
                onUnavailable={(field, reason) => note(`Inserir ${field.name ?? 'campo'}: indisponível, ${reason}`, 'warning')}
              />
            )}
          </Panel>
        )}
        {isOpen('tree') && canDock.tree && (
          <PanelResizer
            label="Largura da estrutura"
            controls="editor-structure-panel"
            side="left"
            value={bounds.tree.width}
            min={bounds.tree.min}
            max={bounds.tree.max}
            onChange={(width) => setPanelWidth('tree', width)}
          />
        )}

        <section aria-label="Visualização do DataWindow" className="flex min-w-0 flex-1 flex-col">
          {tool && toolPick?.ok && (
            <p role="note" className="shrink-0 border-b bg-accent/10 px-3 py-1.5 text-sm text-ink">
              <ToolNote kind={tool} pick={toolPick} fieldName={toolFieldName} />
            </p>
          )}
          {viewing && coverageNoteOpen && limited.length > 0 && (
            <div role="note" data-testid="coverage-note" className="flex shrink-0 items-start gap-2 border-b bg-warning/10 px-3 py-1.5 text-sm text-ink">
              <p className="min-w-0 flex-1">
                Representação parcial neste documento:{' '}
                {limited
                  .map((line) => `${line.count} ${line.entry.label.toLowerCase()} (${line.notDrawn > 0 && line.entry.visual !== 'none' && line.entry.visual !== 'partial' ? 'sem posição' : VISUAL_LABEL[line.entry.visual].toLowerCase()})`)
                  .join(', ')}
                .{' '}
                <button type="button" className="focus-ring rounded underline" onClick={() => setTab('document')}>
                  Ver detalhes
                </button>
              </p>
              <Button variant="ghost" size="icon" aria-label="Fechar aviso de representação parcial" className="size-6" onClick={() => setCoverageNoteOpen(false)}>
                <X aria-hidden />
              </Button>
            </div>
          )}
          {!tool && selected && selectedElements.length === 1 && <Absence element={selected} />}
          <div
            ref={viewportRef}
            data-testid="layout-viewport"
            // Uma região rolável precisa ser alcançável pelo teclado.
            tabIndex={0}
            onClick={() => setSelection(EMPTY_SELECTION)}
            className="focus-ring-inset min-h-0 flex-1 overflow-auto bg-frame"
            style={{ scrollbarGutter: 'stable' }}
          >
            <DesignCanvas
              document={document}
              elementsById={elementsById}
              width={width}
              scale={scale}
              zoom={zoom}
              showGrid={showGrid}
              selectedIds={selectedIds}
              primaryId={selectedId}
              tool={tool}
              readOnly={viewing}
              variant={viewing ? 'view' : 'design'}
              onSelect={(id, mode) => select(id, 'canvas', mode)}
              onSelectArea={(ids, additive) => setSelection((current) => areaSelection(current, ids, additive))}
              onGeometries={(changes, label) => applyGeometries(changes, label)}
              onCreate={create}
              onMoveToBand={applyBandMove}
              onContextMenu={openCanvasMenu}
            />
          </div>
        </section>

        {isOpen('details') && canDock.details && (
          <PanelResizer
            label="Largura dos detalhes"
            controls="editor-details-panel"
            side="right"
            value={bounds.details.width}
            min={bounds.details.min}
            max={bounds.details.max}
            onChange={(width) => setPanelWidth('details', width)}
          />
        )}
        {isOpen('details') && (
          <Panel id="editor-details-panel" title="Detalhes" side="right" floating={!canDock.details} width={bounds.details.width} onClose={() => setFloating(null)}>
            {!viewing && (
              <div className="flex shrink-0 items-center justify-between gap-2 border-b px-1.5 py-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-haspopup="dialog"
                  title="Analisar e aplicar os padrões do perfil, numa janela ampla"
                  onClick={() => openStandards(null)}
                  className="h-7 shrink-0 gap-1.5 px-2 text-xs coarse:h-10"
                >
                  <ListChecks aria-hidden className="size-3.5" />
                  Padrões
                </Button>
                <DetailToggle value={propertiesView} onChange={setPropertiesView} label="Apresentação das propriedades" />
              </div>
            )}
            <div className="flex shrink-0 items-center gap-1 border-b px-1.5 py-1.5">
              <div role="tablist" aria-label="Painel de detalhes" className="flex min-w-0 flex-1 flex-wrap gap-0.5">
                {tabs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === item.id}
                    onClick={() => setTab(item.id)}
                    className={cn(
                      'focus-ring rounded px-2 py-1 text-xs font-medium transition-colors coarse:py-2.5',
                      activeTab === item.id ? 'bg-accent/15 text-ink' : 'text-ink-muted hover:bg-raised hover:text-ink',
                    )}
                  >
                    {tabLabel(item)}
                  </button>
                ))}
              </div>
              {moreTabs.length > 0 && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Mais: ${moreTabs.map(tabLabel).join(', ')}`}
                      className="h-7 shrink-0 gap-1 px-2 text-xs coarse:h-10"
                    >
                      Mais
                      {!viewing && editor.changes > 0 && (
                        <span aria-hidden title={`${editor.changes} alterações`} className="rounded-full bg-accent/15 px-1.5 text-[11px] tabular-nums text-ink">
                          {editor.changes}
                        </span>
                      )}
                      <ChevronDown aria-hidden className="size-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    {moreTabs.map((item) => (
                      <DropdownMenuItem key={item.id} onSelect={() => setTab(item.id)} trailing={item.count}>
                        {item.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
            <div
              ref={detailsRef}
              role="tabpanel"
              aria-label={tabLabel(allTabs.find((item) => item.id === activeTab)!)}
              // Recebe o foco ao abrir as propriedades pelo menu contextual.
              tabIndex={-1}
              className="min-h-0 flex-1 overflow-auto focus:outline-none"
            >
              {activeTab === 'inspect' && (
                <InspectorPanel document={document} element={selected} bands={document.bands} fields={fields} scale={scale} count={selectedElements.length} />
              )}
              {activeTab === 'document' && (
                <>
                  <DocumentOverview document={document} scale={scale} />
                  <div className="border-t">
                    <FileSummary result={result} />
                  </div>
                </>
              )}
              {activeTab === 'properties' &&
                propertiesView === 'advanced' &&
                selectedElements.length > 0 &&
                selectedElements.every((element) => element.category === 'control') && (
                  <BandMover bands={bandOptions} current={currentBand} problem={bandProblem} count={selectedElements.length} onMove={moveSelectionToBand} />
                )}
              {activeTab === 'properties' &&
                (selectedElements.length > 1 ? (
                  <BatchPropertiesPanel elements={selectedElements} onApply={applyBatch} onSelectOne={(id) => select(id, 'outside')} />
                ) : propertiesView === 'simple' ? (
                  <SimplePropertiesPanel
                    element={selected}
                    field={selected ? fieldOfColumn(fields, selected) : null}
                    unitLabel={scale.unitLabel}
                    originalRaw={(attrIndex) => (selected ? editor.originalRaw({ itemKey: selected.id, attrIndex }) : null)}
                    newline={newline}
                    onCommit={commitField}
                    onAdvanced={() => setPropertiesView('advanced')}
                  />
                ) : (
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
                      isNew={selected ? editor.isNew(selected.id) : false}
                      newline={newline}
                      unitLabel={scale.unitLabel}
                      onCommit={commitField}
                      onInsert={insertAttr}
                      onRemoveAdded={removeAddedAttr}
                      references={selectedReferences}
                      outgoing={selectedOutgoing}
                      field={selected ? fieldOfColumn(fields, selected) : null}
                      inherited={selected && editor.isNew(selected.id) && !syntheticKeys.has(selected.id) ? inheritedToReview(selected) : []}
                      synthetic={selected ? syntheticKeys.has(selected.id) : false}
                    />
                  </>
                ))}
              {activeTab === 'changes' && (
                <ChangesPanel report={editor.report} elementsById={elementsById} onSelect={(id) => select(id, 'outside')} onRestore={editor.restore} />
              )}
              {activeTab === 'source' && (
                <SourcePanel source={document.source} element={selected} focusedAttr={focusedAttr} onFocusAttr={setFocusedAttr} />
              )}
              {activeTab === 'diagnostics' && (
                <DiagnosticsPanel
                  diagnostics={document.diagnostics}
                  elementsById={elementsById}
                  activeId={activeDiagnosticId}
                  onShow={showDiagnostic}
                />
              )}
              {activeTab === 'file' && <FileSummary result={result} />}
            </div>
          </Panel>
        )}
      </div>

      <StatusBar document={document} selected={selected} count={selectedElements.length} changes={editor.changes} message={message} />

      <Dialog open={exporting !== null} onOpenChange={(open) => !open && setExporting(null)}>
        {exporting && (
          <ExportDialog originalName={result.file.name} result={exporting} onDownload={download} onCancel={() => setExporting(null)} />
        )}
      </Dialog>
      {!viewing && (
        <StandardsDialog
          open={standardsOpen}
          onOpenChange={setStandardsOpen}
          fileName={result.file.name}
          document={document}
          tree={editor.tree}
          original={result.original.tree}
          detail={propertiesView}
          onDetailChange={setPropertiesView}
          state={standards}
          onStateChange={setStandards}
          view={standardsView}
          onViewChange={setStandardsView}
          onlyColumn={standardsScope}
          onShowAll={() => setStandardsScope(null)}
          onApply={applyStandards}
          onSelect={(id) => {
            setStandardsOpen(false)
            select(id, 'outside')
          }}
          onInsertColumn={armStandardInsert}
          insertArmed={standardInsert}
          undoRedo={{
            canUndo: editor.canUndo,
            canRedo: editor.canRedo,
            undoLabel: editor.undoLabel,
            redoLabel: editor.redoLabel,
            onUndo: editor.undo,
            onRedo: editor.redo,
          }}
        />
      )}
      <ConfirmDialog
        open={confirmRemove !== null}
        title="Excluir controles"
        message={`Excluir ${confirmRemove?.ids.length === 1 ? 'o controle' : `${confirmRemove?.ids.length ?? 0} controles`} do documento de trabalho? Ctrl+Z desfaz; o arquivo original não é alterado.`}
        details={confirmRemove?.warnings ?? []}
        confirmLabel="Excluir"
        onConfirm={() => confirmRemove && removeSelection(confirmRemove.ids)}
        onCancel={() => setConfirmRemove(null)}
      />
      <Dialog open={output === 'image'} onOpenChange={(open) => !open && setOutput(null)}>
        {output === 'image' && <ImageExportDialog {...paperProps} fileName={result.file.name} currentZoom={zoom} onClose={() => setOutput(null)} />}
      </Dialog>
      {output === 'print' && <PrintStage {...paperProps} onDone={closeOutput} />}
      {output === 'present' && <PresentationView {...paperProps} onClose={closeOutput} />}
      <ContextMenu build={menu ? () => menuState(menu) : null} onAction={runMenuAction} onClose={() => setMenu(null)} onClosed={restoreMenuFocus} />
      <ExpressionDialog
        open={pending !== null}
        request={pending?.request}
        band={pending?.band ?? null}
        error={pendingError}
        onConfirm={confirmPending}
        onCancel={() => setPending(null)}
      />
    </div>
  )
}

/**
 * Alvo onde a tecla de menu abre o menu do editor: controle, item da árvore ou área de desenho.
 * Campos de texto nunca: lá o menu nativo vale sempre.
 */
function hasOwnMenu(target: Element): boolean {
  if (target.closest('input, textarea, select, [contenteditable="true"]')) return false
  return target.closest('[data-element-id], [data-tree-id], [data-testid="layout-viewport"]') !== null
}

/** Instrução da ferramenta de criação ativa, sobre o desenho. */
function ToolNote({ kind, pick, fieldName }: { kind: CreateKind; pick: Extract<TemplatePick, { ok: true }>; fieldName: string | null }) {
  const source =
    pick.source === 'document'
      ? `${elementTitle(pick.element)} (modelo do próprio arquivo)`
      : `o modelo sintético da ferramenta (o arquivo não tem modelo utilizável: ${pick.fallback})`
  if (kind === 'column') {
    return <>Inserir Column {fieldName}: clique ou arraste numa banda. Copia os atributos de {source}, com o id do campo e nome próprio. Esc cancela.</>
  }
  const asks = kind === 'compute' ? '; a expressão é pedida em seguida' : kind === 'bitmap' && pick.source === 'synthetic' ? '; o arquivo da imagem é pedido em seguida' : ''
  return (
    <>
      Criar {createDef(kind).label}: clique ou arraste numa banda. O controle copia os atributos de {source}
      {asks}. Esc cancela.
    </>
  )
}

/** Geometria do controle novo: o retângulo arrastado, ou o ponto clicado com o tamanho do modelo. */
function shapeGeometry(template: Geometry, shape: CreateShape): Geometry {
  if (template.kind === 'line') {
    if (shape.x2 === null || shape.y2 === null) {
      return { kind: 'line', x1: shape.x, y1: shape.y, x2: shape.x + (template.x2 - template.x1), y2: shape.y + (template.y2 - template.y1) }
    }
    return { kind: 'line', x1: shape.x, y1: shape.y, x2: shape.x2, y2: shape.y2 }
  }
  if (shape.x2 === null || shape.y2 === null) return { kind: 'box', x: shape.x, y: shape.y, width: template.width, height: template.height }
  return {
    kind: 'box',
    x: Math.max(0, Math.min(shape.x, shape.x2)),
    y: Math.max(0, Math.min(shape.y, shape.y2)),
    width: Math.max(1, Math.abs(shape.x2 - shape.x)),
    height: Math.max(1, Math.abs(shape.y2 - shape.y)),
  }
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

/**
 * Ao lado do desenho, a largura vem do divisor (`PanelResizer`, que também desenha a borda). Por
 * cima do desenho (área estreita), o painel tem largura fixa: a escolhida no divisor não vale ali.
 */
const SIDES = {
  left: { floating: 'sm:right-auto sm:w-64 sm:border-r' },
  right: { floating: 'sm:left-auto sm:w-80 sm:border-l' },
}

interface PanelProps {
  id: string
  title: string
  side: keyof typeof SIDES
  /** Por cima do desenho em vez de ao lado; no celular, uma folha na parte de baixo. */
  floating: boolean
  /** Largura ao lado do desenho, em pixels CSS. */
  width: number
  onClose: () => void
  children: React.ReactNode
}

function Panel({ id, title, side, floating, width, onClose, children }: PanelProps) {
  return (
    <aside
      id={id}
      aria-label={title}
      style={floating ? undefined : { width }}
      className={cn(
        'flex min-h-0 shrink-0 flex-col bg-surface',
        floating && 'absolute inset-x-0 bottom-0 z-30 h-3/5 border-t shadow-overlay sm:top-0 sm:h-auto sm:border-t-0',
        floating && SIDES[side].floating,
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
