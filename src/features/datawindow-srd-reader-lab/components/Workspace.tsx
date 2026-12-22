import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Circle,
  Columns3,
  CopyPlus,
  Group,
  Image,
  Minus,
  MousePointer2,
  RectangleHorizontal,
  Sigma,
  Square,
  SquareRoundCorner,
  StretchHorizontal,
  StretchVertical,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { downloadBytes } from '../edit/download'
import type { ExportResult } from '../edit/export'
import { align, clampDelta, distribute, equalize, layoutProblem, moveAll, placedOf, resizeAll, type AlignEdge, type Axis, type Dimension } from '../edit/layout'
import { encodeBatch, type BatchField, type FieldModel } from '../edit/properties'
import { removalImpact, scanReferences } from '../edit/references'
import { CREATABLE, createDef, inheritedToReview, pickTemplate, type PaletteGroup, type TemplatePick } from '../edit/templates'
import {
  columnCreationProblem,
  createControl,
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
import { BatchPropertiesPanel } from './BatchPropertiesPanel'
import { ChangesPanel } from './ChangesPanel'
import { ConfirmDialog } from './ConfirmDialog'
import { bandHeight, isMovable, type CreateKind, type CreateShape, type SelectMode } from './canvas-model'
import { DesignCanvas } from './DesignCanvas'
import { DiagnosticNavigator } from './DiagnosticNavigator'
import { DiagnosticsPanel } from './DiagnosticsPanel'
import { DocumentBar } from './DocumentBar'
import { EditorToolbar } from './EditorToolbar'
import { ExportDialog } from './ExportDialog'
import { ExpressionDialog } from './ExpressionDialog'
import { FieldsPanel } from './FieldsPanel'
import { FileSummary } from './FileSummary'
import { LayoutToolbar, type ToolbarAction } from './LayoutToolbar'
import { PropertiesPanel } from './PropertiesPanel'
import { areaSelection, EMPTY_SELECTION, liveSelection, nextSelection, single, type Selection } from './selection'
import { SourcePanel } from './SourcePanel'
import { StatusBar, type StatusMessage } from './StatusBar'
import { StructureTree } from './StructureTree'
import { fitZoom, GUTTER, PAPER_MARGIN, stepZoom } from './zoom'

type Loaded = Extract<LabLoad, { status: 'loaded' }>
type Tab = 'properties' | 'changes' | 'source' | 'diagnostics' | 'file'
type PanelId = 'tree' | 'details'
type LeftTab = 'tree' | 'fields'
/** Compute aguardando a expressão: banda e geometria já escolhidas no desenho. */
interface PendingCompute {
  readonly templateKey: string
  readonly band: string
  readonly geometry: Geometry
}

/** De onde veio a seleção: define se o desenho e a árvore rolam até o elemento. */
type Origin = 'canvas' | 'outside'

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
}

/**
 * Editor experimental no layout do protótipo: barra do documento, ferramentas, barra de layout,
 * estrutura à esquerda, desenho no centro, detalhes à direita e barra de estado. Recriado a cada
 * arquivo.
 *
 * Uma só seleção (múltipla) para árvore, desenho e painéis, pela identidade das instruções, que
 * nenhuma edição muda. A **referência** da seleção recebe as alças, o foco do teclado e serve de
 * base para alinhar e igualar dimensões.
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

  const [rawSelection, setSelection] = useState<Selection>(EMPTY_SELECTION)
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
  const [message, setMessage] = useState<StatusMessage | null>(null)
  const [tool, setTool] = useState<CreateKind | null>(null)
  /** Campo de `table(...)` da ferramenta de inserção de Column. */
  const [toolField, setToolField] = useState<number | null>(null)
  const [leftTab, setLeftTab] = useState<LeftTab>('tree')
  const [pendingCompute, setPendingCompute] = useState<PendingCompute | null>(null)
  const [computeError, setComputeError] = useState<string | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<{ readonly ids: readonly string[]; readonly warnings: readonly string[] } | null>(null)
  /** Muda ao soltar as setas: teclas mantidas pressionadas formam uma única operação. */
  const [nudgeToken, setNudgeToken] = useState(0)
  const workspaceRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)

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
    setTab((current) => (current === 'properties' || current === 'source' ? current : 'properties'))
  }

  function showDiagnostic(diagnostic: LabDiagnostic) {
    if (diagnostic.elementId === null || !elementsById.has(diagnostic.elementId)) return
    select(diagnostic.elementId, 'outside', 'replace', diagnostic.id)
    setTab('properties')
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

  function note(text: string, tone: StatusMessage['tone'] = 'success') {
    setMessage({ text, tone })
  }

  /** Toda alteração passa por aqui: uma operação lógica, uma entrada no histórico. */
  function run(label: string, op: Parameters<typeof editor.apply>[1], group: string | null = null): CommitResult {
    setActiveDiagnosticId(null)
    const outcome = editor.apply(label, op, group)
    if (outcome.ok) setMessage(null)
    else note(`${label}: recusado, ${outcome.error}`, 'warning')
    return outcome
  }

  function commitField(field: FieldModel, raw: string): CommitResult {
    if (!selected) return { ok: false, error: 'nenhum elemento selecionado' }
    setMessage(null)
    setActiveDiagnosticId(null)
    return editor.commit(`${field.label} de ${selected.name ?? selected.keyword}`, [
      { ref: { itemKey: selected.id, attrIndex: field.attrIndex }, name: field.name, after: raw },
    ])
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
  const fieldProblem = (field: DataField): string | null => {
    const template = templates.column
    if (!template.ok) return template.reason
    return columnCreationProblem(editor.tree, field.index)
  }
  const toolFieldName = toolField !== null ? (fields[toolField - 1]?.name ?? `campo ${toolField}`) : null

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
  }

  function create(kind: CreateKind, bandId: string, shape: CreateShape) {
    const pick = templates[kind]
    if (!pick.ok || !pick.element.geometry) return
    const template = pick.element
    const geometry = shapeGeometry(template.geometry!, shape)
    const label = createDef(kind).label
    const fieldIndex = kind === 'column' ? toolField : null
    chooseTool(null)
    // Compute: a expressão é pedida antes de criar; nada entra no documento sem ela.
    if (kind === 'compute') {
      setComputeError(null)
      setPendingCompute({ templateKey: template.id, band: bandId, geometry })
      return
    }
    if (kind === 'column' && fieldIndex === null) return
    const [key] = editor.peekKeys(1)
    const historyLabel = kind === 'column' ? `Inserir Column ${fields[fieldIndex! - 1]?.name ?? ''}`.trim() : `Criar ${label}`
    const outcome = run(historyLabel, (tree, mint) =>
      createControl(tree, { templateKey: template.id, band: bandId, geometry, text: createDef(kind).initialText, fieldIndex }, mint()),
    )
    if (!outcome.ok) return
    setSelection(single(key))
    setTab('properties')
    note(
      kind === 'column'
        ? `Column criada para o campo, a partir de ${elementTitle(template)}; table(...) não mudou`
        : `${label} criado a partir de ${elementTitle(template)} (modelo do próprio arquivo)`,
    )
  }

  function confirmCompute(expression: string) {
    if (!pendingCompute) return
    const [key] = editor.peekKeys(1)
    const spec = pendingCompute
    const outcome = editor.apply('Criar Compute', (tree, mint) =>
      createControl(tree, { templateKey: spec.templateKey, band: spec.band, geometry: spec.geometry, text: null, expression }, mint()),
    )
    if (!outcome.ok) {
      setComputeError(`Recusado: ${outcome.error}`)
      return
    }
    setPendingCompute(null)
    setSelection(single(key))
    setTab('properties')
    note('Compute criado; a expressão foi gravada como texto, sem avaliação')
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
    // Eventos de diálogos (portal) também sobem até aqui: com o diálogo aberto, o documento não muda.
    if (target.closest('[role="dialog"]')) return
    const typing = target.closest('input, textarea, select, [contenteditable="true"]') !== null
    if (typing) return
    const inCanvas = viewportRef.current?.contains(target) ?? false
    const inTree = target.closest('nav[aria-label="Estrutura do DataWindow"]') !== null
    const command = (event.ctrlKey || event.metaKey) && !event.altKey
    const key = event.key.toLowerCase()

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

  /** Encerra o grupo de Undo do movimento pelo teclado: a próxima seta abre uma entrada nova. */
  function endNudge() {
    setNudgeToken((token) => token + 1)
  }

  function onKeyUp(event: KeyboardEvent) {
    if (ARROWS[event.key]) endNudge()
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
          unavailable: fields.length === 0 ? 'o documento não tem campos em table(...)' : pick.ok ? null : pick.reason,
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

  const tabs: { id: Tab; label: string }[] = [
    { id: 'properties', label: 'Propriedades' },
    { id: 'changes', label: `Alterações (${editor.changes})` },
    { id: 'source', label: 'Origem no SRD' },
    { id: 'diagnostics', label: `Diagnósticos (${document.diagnostics.length})` },
    { id: 'file', label: 'Arquivo' },
  ]

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={onKeyDown} onKeyUp={onKeyUp} onBlur={endNudge} onPointerDown={endNudge}>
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
      <LayoutToolbar
        groups={[[selectAction], ...paletteGroups, manageActions, alignActions, distributeActions, equalizeActions]}
        summary={summary}
        onUnavailable={(action) => note(`${action.label} indisponível: ${action.unavailable}`, 'warning')}
      />

      <div ref={workspaceRef} className="relative flex min-h-0 flex-1">
        {isOpen('tree') && (
          <Panel title="Estrutura" side="left" floating={!canDock.tree} onClose={() => setFloating(null)}>
            <div role="tablist" aria-label="Painel lateral" className="flex shrink-0 gap-0.5 border-b p-1.5">
              {(
                [
                  { id: 'tree', label: 'Estrutura' },
                  { id: 'fields', label: `Campos (${fields.length})` },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={leftTab === item.id}
                  onClick={() => setLeftTab(item.id)}
                  className={cn(
                    'focus-ring rounded px-2 py-1 text-xs font-medium transition-colors coarse:py-2.5',
                    leftTab === item.id ? 'bg-accent/15 text-ink' : 'text-ink-muted hover:bg-raised hover:text-ink',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {leftTab === 'tree' ? (
              <StructureTree
                document={document}
                elementsById={elementsById}
                selectedIds={selectedIds}
                selectedId={selectedId}
                revealToken={revealToken}
                warned={warned}
                onSelect={(id, mode) => select(id, 'outside', mode)}
              />
            ) : (
              <FieldsPanel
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

        <section aria-label="Visualização do DataWindow" className="flex min-w-0 flex-1 flex-col">
          {tool && templates[tool].ok && (
            <p role="note" className="shrink-0 border-b bg-accent/10 px-3 py-1.5 text-sm text-ink">
              <ToolNote kind={tool} template={(templates[tool] as Extract<TemplatePick, { ok: true }>).element} fieldName={toolFieldName} />
            </p>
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
              onSelect={(id, mode) => select(id, 'canvas', mode)}
              onSelectArea={(ids, additive) => setSelection((current) => areaSelection(current, ids, additive))}
              onGeometries={(changes, label) => applyGeometries(changes, label)}
              onCreate={create}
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
              {tab === 'properties' &&
                (selectedElements.length > 1 ? (
                  <BatchPropertiesPanel elements={selectedElements} onApply={applyBatch} onSelectOne={(id) => select(id, 'outside')} />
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
                      field={selected ? fieldOfColumn(fields, selected) : null}
                      inherited={selected && editor.isNew(selected.id) ? inheritedToReview(selected) : []}
                    />
                  </>
                ))}
              {tab === 'changes' && (
                <ChangesPanel report={editor.report} elementsById={elementsById} onSelect={(id) => select(id, 'outside')} onRestore={editor.restore} />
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

      <StatusBar document={document} selected={selected} count={selectedElements.length} changes={editor.changes} message={message} />

      <Dialog open={exporting !== null} onOpenChange={(open) => !open && setExporting(null)}>
        {exporting && (
          <ExportDialog originalName={result.file.name} result={exporting} onDownload={download} onCancel={() => setExporting(null)} />
        )}
      </Dialog>
      <ConfirmDialog
        open={confirmRemove !== null}
        title="Excluir controles"
        message={`Excluir ${confirmRemove?.ids.length === 1 ? 'o controle' : `${confirmRemove?.ids.length ?? 0} controles`} do documento de trabalho? Ctrl+Z desfaz; o arquivo original não é alterado.`}
        details={confirmRemove?.warnings ?? []}
        confirmLabel="Excluir"
        onConfirm={() => confirmRemove && removeSelection(confirmRemove.ids)}
        onCancel={() => setConfirmRemove(null)}
      />
      <ExpressionDialog
        open={pendingCompute !== null}
        band={pendingCompute?.band ?? null}
        error={computeError}
        onConfirm={confirmCompute}
        onCancel={() => setPendingCompute(null)}
      />
    </div>
  )
}

/** Instrução da ferramenta de criação ativa, sobre o desenho. */
function ToolNote({ kind, template, fieldName }: { kind: CreateKind; template: LabElement; fieldName: string | null }) {
  const source = `${elementTitle(template)} (modelo do próprio arquivo)`
  if (kind === 'column') {
    return <>Inserir Column {fieldName}: clique ou arraste numa banda. Copia os atributos de {source}, com o id e o nome do campo. Esc cancela.</>
  }
  return (
    <>
      Criar {createDef(kind).label}: clique ou arraste numa banda. O controle copia os atributos de {source}
      {kind === 'compute' ? '; a expressão é pedida em seguida' : ''}. Esc cancela.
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
