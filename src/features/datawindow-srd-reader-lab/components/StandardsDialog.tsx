import { useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { CheckCheck, Download, FileUp, ListChecks, LocateFixed, MousePointerClick, Plus, Redo2, Search, Settings2, SlidersHorizontal, Undo2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuNote, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import { FAMILY_LABELS, type EditFamily } from '../edit/column-spec'
import { downloadBlob } from '../edit/download'
import { dataFields, type DataField } from '../model/fields'
import type { LabDocument } from '../model/types'
import {
  analyze,
  decisionKey,
  isSafe,
  own,
  STATUS_LABELS,
  templatesForColumn,
  type ColumnReport,
  type Decisions,
  type FieldDecision,
  type Finding,
  type FindingStatus,
  type PlannedChange,
} from '../standards/analyze'
import { batchLabel, ordered, withPreflight } from '../standards/apply'
import { classify, dataKindOf, ORIGIN_LABELS, templateKindOf, type Classification } from '../standards/classify'
import {
  CATEGORY_LABELS,
  DEMO_PROFILE,
  MAX_PROFILE_BYTES,
  parseProfileText,
  profileToJson,
  type CategoryRule,
  type FieldCategory,
  type StandardsProfile,
} from '../standards/profile'
import type { StandardsState } from '../standards/session'
import { templatesFor } from '../standards/validation'
import type { CommitResult, Editor } from '../use-editor'
import { DetailToggle, type DetailLevel } from './DetailToggle'
import type { StandardsView, UndoRedo } from './standards-view'

type SrdTree = Editor['tree']

/**
 * Janela "Padrões de DataWindow": área de trabalho ampla para analisar o documento de trabalho com
 * o perfil carregado e aplicar só o que o usuário escolher, numa única operação do histórico.
 * Nenhuma regra mora aqui: análise, classificação, conferência e aplicação vêm de `standards/`.
 *
 * Dois níveis: a lista compacta de Columns (com busca e filtros) e, ao lado, os detalhes da Column
 * escolhida (informações do campo e regras). Perfil e informações ficam só na memória da aba; o
 * estado da janela (`StandardsView`) mora no editor, para fechar e reabrir sem perder nada.
 */

interface StandardsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  fileName: string
  document: LabDocument
  tree: SrdTree
  original: SrdTree
  detail: DetailLevel
  onDetailChange: (next: DetailLevel) => void
  state: StandardsState
  onStateChange: (next: StandardsState) => void
  view: StandardsView
  onViewChange: Dispatch<SetStateAction<StandardsView>>
  /** Só esta Column (nome), aberta por "Aplicar padrão à Column". */
  onlyColumn: string | null
  onShowAll: () => void
  onApply: (changes: readonly PlannedChange[], label: string) => CommitResult
  /** Seleciona o elemento no desenho (a janela fecha). */
  onSelect: (id: string) => void
  /** Arma a inserção de Column com padrão para o campo; a posição é escolhida no desenho. */
  onInsertColumn: (fieldIndex: number) => void
  insertArmed: number | null
  undoRedo: UndoRedo
}

const STATUS_STYLE: Record<FindingStatus, string> = {
  conforme: 'border-success/40 text-success',
  divergente: 'border-warning/50 text-warning',
  'requer-informacao': 'border-accent/50 text-accent-ink',
  'nao-verificavel': 'border-line-strong text-ink-muted',
  'nao-aplicavel': 'border-line text-ink-faint',
}

const STATUS_DOT: Record<FindingStatus, string> = {
  conforme: 'bg-success',
  divergente: 'bg-warning',
  'requer-informacao': 'bg-accent',
  'nao-verificavel': 'bg-ink-muted',
  'nao-aplicavel': 'bg-line-strong',
}

const STATUS_ORDER: readonly FindingStatus[] = ['conforme', 'divergente', 'requer-informacao', 'nao-verificavel', 'nao-aplicavel']

const EMPTY: ReadonlySet<string> = new Set()

const ACTIONABLE: ReadonlySet<FindingStatus> = new Set(['divergente', 'requer-informacao', 'nao-verificavel'])

const INPUT = 'focus-ring h-7 w-full min-w-0 rounded border border-line bg-surface px-2 text-xs text-ink coarse:h-10'
const LABEL = 'block text-[11px] text-ink-faint'
const NO_CATEGORY = '__none'

function Badge({ status }: { status: FindingStatus }) {
  return <span className={cn('inline-flex shrink-0 whitespace-nowrap rounded border px-1.5 text-[11px] font-medium', STATUS_STYLE[status])}>{STATUS_LABELS[status]}</span>
}

function clean(decision: FieldDecision): FieldDecision {
  return Object.fromEntries(Object.entries(decision).filter(([, value]) => value !== undefined && value !== '')) as FieldDecision
}

/** Situação de um conjunto de constatações, na ordem de gravidade da análise. */
function worstOf(findings: readonly Finding[]): FindingStatus {
  for (const status of ['divergente', 'requer-informacao', 'nao-verificavel'] as const) if (findings.some((item) => item.status === status)) return status
  return 'conforme'
}

const columnTitle = (column: ColumnReport) => column.element.name ?? column.facts.fieldName ?? column.element.id
const columnKey = (column: ColumnReport) => `column:${columnTitle(column).toLowerCase()}`
function uniqueKey(key: string, id: string, seen: Set<string>): string {
  const unique = seen.has(key) ? `${key}#${id}` : key
  seen.add(unique)
  return unique
}

/** Principal pendência da Column, numa linha: a primeira divergência, ou o que falta. */
function summaryOf(findings: readonly Finding[], ignored: ReadonlySet<string>, advanced: boolean): string {
  const open = findings.filter((item) => ACTIONABLE.has(item.status) && !ignored.has(item.id))
  if (open.length === 0) return findings.some((item) => ACTIONABLE.has(item.status)) ? 'Pendências ignoradas' : 'Sem pendências'
  const first = open.find((item) => item.status === 'divergente') ?? open.find((item) => item.status === 'requer-informacao') ?? open[0]
  const label = advanced ? first.property : first.propertyLabel
  const text =
    first.status === 'divergente' && first.recommended !== null
      ? `${label}: ${first.current ?? 'ausente'} → ${first.recommended}`
      : first.status === 'requer-informacao'
        ? `${label}: falta informação`
        : `${label}: ${first.reason}`
  return open.length > 1 ? `${text} (+${open.length - 1})` : text
}

export function StandardsDialog(props: StandardsDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && (
        <DialogContent title="Padrões de DataWindow" placement="wide">
          <Workbench {...props} />
        </DialogContent>
      )}
    </Dialog>
  )
}

function Workbench(props: StandardsDialogProps) {
  const { document, tree, original, detail, state, onStateChange, onlyColumn, view, onViewChange: setView } = props
  const { profile, decisions, ignored } = state
  const advanced = detail === 'advanced'
  const selected: ReadonlySet<string> = view.picked.tree === tree ? view.picked.ids : EMPTY
  const patch = (next: Partial<StandardsView>) => setView((current) => ({ ...current, ...next }))
  const setSelected = (change: ReadonlySet<string> | ((current: ReadonlySet<string>) => ReadonlySet<string>)) =>
    setView((current) => {
      const base = current.picked.tree === tree ? current.picked.ids : EMPTY
      return { ...current, picked: { tree, ids: typeof change === 'function' ? change(base) : change } }
    })
  const [preview, setPreview] = useState<readonly Finding[] | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const fields = useMemo(() => dataFields(document), [document])
  const fieldNames = useMemo(() => fields.flatMap((field) => (field.name ? [field.name] : [])), [fields])
  const report = useMemo(() => analyze({ document, tree, profile, decisions, onlyColumn }), [document, tree, profile, decisions, onlyColumn])
  // Conferência prévia de cada alteração contra a exportação: o que seria recusado fica bloqueado.
  const columns = useMemo(
    () => report.columns.map((column) => ({ ...column, findings: withPreflight(column.findings, tree, original) })),
    [report.columns, tree, original],
  )
  const general = useMemo(() => withPreflight(report.general, tree, original), [report.general, tree, original])
  const all = useMemo(() => [...columns.flatMap((column) => column.findings), ...general], [columns, general])
  const safe = useMemo(() => all.filter((item) => isSafe(item) && !ignored.has(item.id)), [all, ignored])

  const update = (next: Partial<StandardsState>) => onStateChange({ ...state, ...next })
  const setDecision = (fieldName: string, change: Partial<FieldDecision>) => {
    const key = fieldName.toLowerCase()
    const current = own(decisions.fields, key) ?? {}
    update({ decisions: { ...decisions, fields: { ...decisions.fields, [key]: clean({ ...current, ...change }) } } })
  }
  const toggle = (id: string) =>
    setSelected((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleMany = (ids: readonly string[], on: boolean) =>
    setSelected((current) => {
      const next = new Set(current)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })
  const ignore = (id: string, value: boolean) => {
    const next = new Set(ignored)
    if (value) next.add(id)
    else next.delete(id)
    update({ ignored: next })
    setSelected((current) => new Set([...current].filter((item) => item !== id)))
  }

  function apply(findings: readonly Finding[]) {
    const changes = ordered(findings.flatMap((item) => (item.change ? [item.change] : [])))
    // "Aplicar padrão à Column X" só quando todas as alterações são de uma mesma Column.
    const single = new Set(findings.map((item) => item.subjectId)).size === 1 && columns.some((column) => column.element.id === findings[0].subjectId)
    const subject = onlyColumn ?? (single ? findings[0].subjectLabel : null)
    const result = props.onApply(changes, batchLabel(changes.length, subject))
    setPreview(null)
    patch({
      // Desfazer pode devolver a mesma árvore: as marcações já usadas não voltam sozinhas.
      picked: result.ok ? { tree: null, ids: EMPTY } : view.picked,
      outcome: result.ok
        ? `${changes.length} ${changes.length === 1 ? 'alteração aplicada' : 'alterações aplicadas'} numa única operação (Ctrl+Z desfaz tudo)`
        : `Nada foi aplicado: ${result.error}`,
    })
  }

  async function loadProfile(file: File) {
    setProfileError(null)
    if (file.size > MAX_PROFILE_BYTES) {
      setProfileError('arquivo de perfil grande demais')
      return
    }
    let text: string
    try {
      text = await file.text()
    } catch {
      setProfileError('o navegador não conseguiu ler o arquivo')
      return
    }
    const result = parseProfileText(text)
    if (!result.ok) setProfileError(result.error)
    else update({ profile: result.profile, ignored: new Set() })
  }

  const s = report.summary
  // Percentual só quando tudo foi verificado: Columns e regras do DataWindow e dos Texts.
  const generalPending = general.some((item) => ACTIONABLE.has(item.status))
  const percentage = s.columns > 0 && s.naoVerificaveis === 0 && s.requerInformacao === 0 && !generalPending ? Math.round((s.conformes / s.columns) * 100) : null
  const chosen = all.filter((item) => selected.has(item.id) && isSafe(item))

  // ── Lista ──────────────────────────────────────────────────────────────────
  // Chave pelo nome (sobrevive à troca de estilo, que recria a Column com outra identidade); nomes
  // repetidos ganham a identidade para não confundir linhas.
  const seen = new Set<string>()
  const rows = columns.map((column) => ({
    key: uniqueKey(columnKey(column), column.element.id, seen),
    title: columnTitle(column),
    column,
    safe: column.findings.filter((item) => isSafe(item) && !ignored.has(item.id)),
  }))
  const query = view.query.trim().toLowerCase()
  const matchesStatus = (findings: readonly Finding[], status: FindingStatus) =>
    status === 'nao-aplicavel' ? findings.some((item) => item.status === status) : worstOf(findings) === status
  const visibleRows = rows.filter(
    (row) =>
      (!query || row.title.toLowerCase().includes(query) || (row.column.facts.fieldName ?? '').toLowerCase().includes(query)) &&
      (!view.status || matchesStatus(row.column.findings, view.status)) &&
      (!view.category || (row.column.classification.category ?? NO_CATEGORY) === view.category) &&
      (!view.safeOnly || row.safe.length > 0),
  )
  const generalSafe = general.filter((item) => isSafe(item) && !ignored.has(item.id))
  const showGeneral =
    !onlyColumn &&
    general.length > 0 &&
    !query &&
    !view.category &&
    (!view.status || matchesStatus(general, view.status)) &&
    (!view.safeOnly || generalSafe.length > 0)
  const categories = [...new Set(rows.map((row) => row.column.classification.category ?? NO_CATEGORY))]
  const extraFilters = (view.category ? 1 : 0) + (view.safeOnly ? 1 : 0) + (view.showAll ? 1 : 0)
  const filtered = !!query || !!view.status || !!view.category || view.safeOnly

  // Item em detalhe: o escolhido, enquanto existir (mesmo fora do filtro, para não sumir ao informar
  // um campo); senão o primeiro da lista.
  const exists = (key: string | null) =>
    key !== null && (key === 'general' ? !onlyColumn && general.length > 0 : key === 'new' ? !onlyColumn : rows.some((row) => row.key === key))
  const active = onlyColumn
    ? (rows[0]?.key ?? null)
    : exists(view.active)
      ? view.active
      : showGeneral
        ? 'general'
        : (visibleRows[0]?.key ?? null)
  const activeRow = rows.find((row) => row.key === active) ?? null
  const showAllRules = view.showAll || view.status === 'conforme' || view.status === 'nao-aplicavel'
  const listProps = { showAll: showAllRules, advanced, selected, ignored, toggle, ignore, onApplyOne: (item: Finding) => setPreview([item]) }

  const counts: Record<FindingStatus, number> = {
    conforme: s.conformes,
    divergente: s.divergentes,
    'requer-informacao': s.requerInformacao,
    'nao-verificavel': s.naoVerificaveis,
    'nao-aplicavel': s.regrasNaoAplicaveis,
  }
  const { undoRedo } = props

  return (
    <div className="flex min-h-0 flex-1 flex-col text-xs" data-standards-dialog>
      {/* ── Cabeçalho ── */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          <ListChecks aria-hidden className="size-5 shrink-0 text-accent-ink" />
          <div className="min-w-0">
            {/* O título acessível do diálogo já é este texto (DialogContent): aqui só o visual. */}
            <h2 aria-hidden className="text-base font-semibold leading-tight text-ink">
              Padrões de DataWindow
            </h2>
            <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-ink-muted">
              <span className="min-w-0 max-w-[40ch] truncate font-mono" title={props.fileName}>
                <span className="sr-only">DataWindow analisado: </span>
                {props.fileName}
              </span>
              <span aria-hidden className="text-ink-faint">·</span>
              <span className="min-w-0 truncate" title={profile.description || undefined}>
                <span className="text-ink-faint">Perfil </span>
                <span className="font-medium text-ink">{profile.name}</span>
              </span>
              <span aria-hidden className="text-ink-faint">·</span>
              <span data-testid="standards-analysis-state">
                {onlyColumn ? `Análise só da Column ${onlyColumn}` : `Análise atualizada: ${s.columns} ${s.columns === 1 ? 'Column' : 'Columns'}`}
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DetailToggle value={detail} onChange={props.onDetailChange} label="Nível de detalhe dos padrões" />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="secondary">
                <Settings2 aria-hidden />
                Perfil
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem icon={FileUp} onSelect={() => fileRef.current?.click()}>
                Carregar perfil (JSON)
              </DropdownMenuItem>
              <DropdownMenuItem icon={Download} onSelect={() => downloadBlob(new Blob([profileToJson(profile)], { type: 'application/json' }), `${profile.id}.json`)}>
                Exportar perfil
              </DropdownMenuItem>
              {profile !== DEMO_PROFILE && (
                <DropdownMenuItem icon={Undo2} onSelect={() => update({ profile: DEMO_PROFILE, ignored: new Set() })}>
                  Usar demonstração
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuNote>O perfil é lido só nesta aba: nada é enviado nem guardado no navegador.</DropdownMenuNote>
            </DropdownMenuContent>
          </DropdownMenu>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            aria-label="Arquivo de perfil de padrões"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) void loadProfile(file)
            }}
          />
          <DialogClose asChild>
            <Button variant="ghost" size="icon" aria-label="Fechar Padrões" className="size-8 coarse:size-11">
              <X aria-hidden />
            </Button>
          </DialogClose>
        </div>
      </header>
      {profileError && (
        <p role="alert" className="shrink-0 border-b bg-danger/10 px-4 py-1.5 text-danger">
          Perfil recusado: {profileError}
        </p>
      )}

      {/* ── Resumo: também filtra a lista pela situação ── */}
      <section aria-label="Resumo da conformidade" className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b bg-frame/60 px-4 py-2">
        <p className="mr-2 text-ink-muted">
          <span data-testid="standards-columns" className="text-sm font-semibold tabular-nums text-ink">
            {s.columns}
          </span>{' '}
          Columns analisadas
        </p>
        {STATUS_ORDER.map((status) => (
          <button
            key={status}
            type="button"
            aria-pressed={view.status === status}
            title={status === 'nao-aplicavel' ? 'Regras que não se aplicam (contagem de regras); filtra as Columns que as têm' : `Filtrar as Columns: ${STATUS_LABELS[status]}`}
            onClick={() => patch({ status: view.status === status ? null : status })}
            className={cn(
              'focus-ring inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 transition-colors coarse:py-2',
              view.status === status ? 'border-accent-ink bg-accent/15 text-ink' : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink',
            )}
          >
            <span aria-hidden className={cn('size-1.5 rounded-full', STATUS_DOT[status])} />
            {STATUS_LABELS[status]}{' '}
            <span className="font-semibold tabular-nums text-ink">{counts[status]}</span>
          </button>
        ))}
        <p className="ml-auto text-[11px] text-ink-faint">
          {percentage !== null ? `${percentage}% das Columns conformes.` : 'Percentual não calculado: há regras que não puderam ser verificadas ou que dependem de informação.'}
        </p>
      </section>

      {/* ── Busca e filtros ── */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2">
        <label className="relative flex min-w-48 max-w-72 flex-1 items-center">
          <Search aria-hidden className="pointer-events-none absolute left-2 size-3.5 text-ink-faint" />
          <input
            type="search"
            aria-label="Buscar Column"
            placeholder="Buscar Column ou campo"
            value={view.query}
            onChange={(event) => patch({ query: event.target.value })}
            className={cn(INPUT, 'pl-7')}
          />
        </label>
        <Button
          size="sm"
          variant={view.filtersOpen ? 'secondary' : 'ghost'}
          aria-expanded={view.filtersOpen}
          aria-controls="standards-filters"
          onClick={() => patch({ filtersOpen: !view.filtersOpen })}
        >
          <SlidersHorizontal aria-hidden />
          Filtros{extraFilters > 0 ? ` (${extraFilters})` : ''}
        </Button>
        {onlyColumn && (
          <span className="flex items-center gap-1.5 rounded border border-accent/40 bg-accent/5 py-0.5 pl-2 pr-0.5">
            Somente a Column <code className="code-text">{onlyColumn}</code>
            <Button size="sm" variant="ghost" onClick={props.onShowAll}>
              Ver todas
            </Button>
          </span>
        )}
        {filtered && (
          <Button size="sm" variant="ghost" onClick={() => patch({ query: '', status: null, category: '', safeOnly: false })}>
            Limpar filtros
          </Button>
        )}
        <span className="ml-auto tabular-nums text-ink-faint" aria-live="polite">
          {visibleRows.length} de {rows.length} {rows.length === 1 ? 'Column' : 'Columns'}
        </span>
      </div>
      {view.filtersOpen && (
        <div id="standards-filters" className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-b bg-frame/60 px-4 py-2">
          <label className="flex items-center gap-1.5 text-ink-muted">
            Tipo de campo
            <select className={cn(INPUT, 'w-auto')} value={view.category} onChange={(event) => patch({ category: event.target.value })}>
              <option value="">Todos</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category === NO_CATEGORY ? 'Sem classificação' : CATEGORY_LABELS[category as FieldCategory]}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-1.5 text-ink-muted">
            <input type="checkbox" checked={view.safeOnly} onChange={(event) => patch({ safeOnly: event.target.checked })} />
            Só com aplicação automática segura
          </label>
          <label className="flex items-center gap-1.5 text-ink-muted">
            <input type="checkbox" checked={view.showAll} onChange={(event) => patch({ showAll: event.target.checked })} />
            Mostrar regras conformes nos detalhes
          </label>
        </div>
      )}

      {/* ── Lista e detalhes ── */}
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:grid-rows-1">
        <div className="min-h-0 overflow-auto border-b lg:border-b-0 lg:border-r" data-testid="standards-list">
          <table className="w-full table-fixed border-collapse" aria-label="Columns analisadas">
            {/* Larguras fixas: o Resumo fica com o espaço que sobra, sem empurrar as outras colunas. */}
            <colgroup>
              <col className="w-10" />
              <col className="w-[24%]" />
              <col className="hidden w-[15%] sm:table-column" />
              <col className="w-[8rem]" />
              <col className="hidden md:table-column" />
              <col className="w-[5.5rem]" />
            </colgroup>
            <thead className="sticky top-0 z-10 bg-surface text-left text-[11px] text-ink-faint shadow-[inset_0_-1px_0_theme(colors.line.DEFAULT)]">
              <tr>
                <th className="w-8 py-1.5 pl-4 font-normal">
                  <span className="sr-only">Marcar alterações seguras</span>
                </th>
                <th className="py-1.5 pr-2 font-normal">Campo</th>
                <th className="hidden py-1.5 pr-2 font-normal sm:table-cell">Categoria</th>
                <th className="py-1.5 pr-2 font-normal">Situação</th>
                <th className="hidden py-1.5 pr-2 font-normal md:table-cell">Resumo</th>
                <th className="py-1.5 pr-4 text-right font-normal">Ação</th>
              </tr>
            </thead>
            <tbody>
              {showGeneral && (
                <ListRow
                  rowKey="general"
                  active={active === 'general'}
                  title="DataWindow e Texts"
                  category="Regras gerais"
                  status={worstOf(general)}
                  summary={summaryOf(general, ignored, advanced)}
                  safe={generalSafe}
                  selected={selected}
                  onToggleMany={toggleMany}
                  onOpen={() => patch({ active: 'general' })}
                  onApply={() => setPreview(generalSafe)}
                />
              )}
              {visibleRows.map((row) => (
                <ListRow
                  key={row.key}
                  rowKey={row.key}
                  active={active === row.key}
                  title={row.title}
                  category={
                    (row.column.classification.category ? CATEGORY_LABELS[row.column.classification.category] : 'Sem classificação') +
                    (advanced && row.column.facts.field?.type ? ` · ${row.column.facts.field.type}` : '')
                  }
                  status={row.column.status}
                  summary={summaryOf(row.column.findings, ignored, advanced)}
                  safe={row.safe}
                  selected={selected}
                  onToggleMany={toggleMany}
                  onOpen={() => patch({ active: row.key })}
                  onApply={() => setPreview(row.safe)}
                />
              ))}
            </tbody>
          </table>
          {visibleRows.length === 0 && !showGeneral && (
            <p className="px-4 py-6 text-center text-ink-muted">
              {rows.length === 0 ? (onlyColumn ? 'A Column não foi encontrada no documento.' : 'O documento não tem Columns.') : 'Nenhuma Column corresponde à busca e aos filtros.'}
            </p>
          )}
          {!onlyColumn && (
            <div className="border-t px-4 py-2">
              <Button size="sm" variant={active === 'new' ? 'secondary' : 'ghost'} aria-pressed={active === 'new'} onClick={() => patch({ active: 'new' })}>
                <Plus aria-hidden />
                Nova Column com padrão
              </Button>
            </div>
          )}
        </div>

        <div className="min-h-0 overflow-auto" data-testid="standards-details">
          {active === 'general' && (
            <section aria-label="DataWindow e Texts" className="space-y-3 p-4">
              <DetailHeader title="DataWindow e Texts" status={worstOf(general)} subtitle="Regras do DataWindow e dos rótulos (Texts)" />
              {report.presentation !== 'grid' && (
                <label className="block max-w-sm">
                  <span className={LABEL}>Estilo do DataWindow (o SRD não distingue FreeForm de Tabular)</span>
                  <select
                    className={INPUT}
                    value={decisions.presentation ?? ''}
                    onChange={(event) => update({ decisions: { ...decisions, presentation: (event.target.value || undefined) as Decisions['presentation'] } })}
                  >
                    <option value="">— informe —</option>
                    <option value="freeform">FreeForm</option>
                    <option value="tabular">Tabular</option>
                  </select>
                </label>
              )}
              <FindingList findings={general} {...listProps} />
            </section>
          )}
          {activeRow && (
            <ColumnDetail
              column={activeRow.column}
              profile={profile}
              fieldNames={fieldNames}
              advanced={advanced}
              onDecision={(change) => {
                const key = decisionKey(activeRow.column.facts.fieldName, activeRow.column.element.name)
                if (key) setDecision(key, change)
              }}
              onLocate={activeRow.column.element.geometry ? () => props.onSelect(activeRow.column.element.id) : null}
              list={<FindingList findings={activeRow.column.findings} {...listProps} />}
            />
          )}
          {active === 'new' && (
            <div className="p-4">
              <NewColumnSection
                fields={fields}
                profile={profile}
                decisions={decisions}
                fieldNames={fieldNames}
                advanced={advanced}
                value={view.newField}
                onChange={(newField) => patch({ newField })}
                onDecision={setDecision}
                onInsert={props.onInsertColumn}
                armed={props.insertArmed}
              />
            </div>
          )}
          {active === null && <p className="p-4 text-ink-muted">Escolha uma Column na lista para ver as regras e informar o que faltar.</p>}
        </div>
      </div>

      {/* ── Ações ── */}
      <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t bg-frame/60 px-4 py-2.5">
        <p role="status" className={cn('min-w-0 flex-1 text-ink', !view.outcome && 'sr-only')}>
          {view.outcome}
        </p>
        {!view.outcome && <p className="hidden min-w-0 flex-1 text-ink-faint md:block">Nada é aplicado sem revisão: marque as alterações seguras e revise antes de aplicar.</p>}
        {!view.outcome && <span aria-hidden className="flex-1 md:hidden" />}
        <Button size="sm" variant="ghost" disabled={!undoRedo.canUndo} onClick={undoRedo.onUndo} title={undoRedo.undoLabel ? `Desfazer: ${undoRedo.undoLabel}` : undefined}>
          <Undo2 aria-hidden />
          Desfazer
        </Button>
        <Button size="sm" variant="ghost" disabled={!undoRedo.canRedo} onClick={undoRedo.onRedo} title={undoRedo.redoLabel ? `Refazer: ${undoRedo.redoLabel}` : undefined}>
          <Redo2 aria-hidden />
          Refazer
        </Button>
        <span aria-hidden className="mx-1 h-5 w-px bg-line" />
        {chosen.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
            Limpar marcação
          </Button>
        )}
        <Button size="sm" variant="secondary" disabled={safe.length === 0} onClick={() => setSelected(new Set(safe.map((item) => item.id)))}>
          <CheckCheck aria-hidden />
          Selecionar seguras ({safe.length})
        </Button>
        <Button size="sm" variant="primary" disabled={chosen.length === 0} onClick={() => setPreview(chosen)}>
          <ListChecks aria-hidden />
          Revisar e aplicar ({chosen.length})
        </Button>
      </footer>

      <PreviewDialog findings={preview} advanced={advanced} onCancel={() => setPreview(null)} onConfirm={() => preview && apply(preview)} />
    </div>
  )
}

// ── Linha da lista ───────────────────────────────────────────────────────────

interface ListRowProps {
  rowKey: string
  active: boolean
  title: string
  category: string
  status: FindingStatus
  summary: string
  safe: readonly Finding[]
  selected: ReadonlySet<string>
  onToggleMany: (ids: readonly string[], on: boolean) => void
  onOpen: () => void
  onApply: () => void
}

function ListRow({ rowKey, active, title, category, status, summary, safe, selected, onToggleMany, onOpen, onApply }: ListRowProps) {
  const ids = safe.map((item) => item.id)
  const marked = ids.filter((id) => selected.has(id)).length
  return (
    <tr
      data-standards-row={rowKey}
      aria-selected={active}
      onClick={onOpen}
      className={cn('cursor-pointer border-t border-line align-middle transition-colors', active ? 'bg-accent/10' : 'hover:bg-raised')}
    >
      <td className="py-1.5 pl-4" onClick={(event) => event.stopPropagation()}>
        <input
          type="checkbox"
          aria-label={`Marcar as alterações seguras de ${title}`}
          disabled={ids.length === 0}
          checked={ids.length > 0 && marked === ids.length}
          ref={(input) => {
            if (input) input.indeterminate = marked > 0 && marked < ids.length
          }}
          onChange={(event) => onToggleMany(ids, event.target.checked)}
        />
      </td>
      <td className="py-1.5 pr-2">
        <button
          type="button"
          aria-current={active || undefined}
          aria-label={`Detalhes de ${title}`}
          onClick={(event) => {
            event.stopPropagation()
            onOpen()
          }}
          className={cn('focus-ring block max-w-full truncate rounded text-left font-medium', active ? 'text-ink' : 'text-ink hover:underline')}
        >
          {title}
        </button>
      </td>
      <td className="hidden truncate py-1.5 pr-2 text-ink-muted sm:table-cell" title={category}>{category}</td>
      <td className="py-1.5 pr-2">
        <Badge status={status} />
      </td>
      <td className="hidden truncate py-1.5 pr-2 text-ink-muted md:table-cell" title={summary}>
        {summary}
      </td>
      <td className="whitespace-nowrap py-1.5 pr-4 text-right" onClick={(event) => event.stopPropagation()}>
        {safe.length > 0 ? (
          <button type="button" aria-label={`Aplicar padrão a ${title} (${safe.length})`} className="focus-ring rounded px-1 font-medium text-accent-ink underline" onClick={onApply}>
            Aplicar ({safe.length})
          </button>
        ) : (
          <span className="text-ink-faint">—</span>
        )}
      </td>
    </tr>
  )
}

function DetailHeader({ title, status, subtitle, action }: { title: string; status: FindingStatus; subtitle: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-2.5">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          <Badge status={status} />
        </div>
        <p className="mt-0.5 text-ink-muted">{subtitle}</p>
      </div>
      {action}
    </div>
  )
}

// ── Recomendações ────────────────────────────────────────────────────────────

interface FindingListProps {
  findings: readonly Finding[]
  showAll: boolean
  advanced: boolean
  selected: ReadonlySet<string>
  ignored: ReadonlySet<string>
  toggle: (id: string) => void
  ignore: (id: string, value: boolean) => void
  onApplyOne: (finding: Finding) => void
}

function FindingList({ findings, showAll, advanced, selected, ignored, toggle, ignore, onApplyOne }: FindingListProps) {
  const visible = findings.filter((item) => showAll || ACTIONABLE.has(item.status))
  if (visible.length === 0) return <p className="text-ink-faint">Nada a ajustar{showAll ? '' : ' (marque "Mostrar conformes" para ver todas as regras)'}.</p>
  return (
    <ul className="space-y-1" aria-label="Recomendações">
      {visible.map((item) => {
        const isIgnored = ignored.has(item.id)
        const applicable = isSafe(item) && !isIgnored
        return (
          <li key={item.id} data-finding={item.ruleId} className={cn('rounded border border-line p-1.5', isIgnored && 'opacity-60')}>
            <div className="flex items-start gap-1.5">
              <input
                type="checkbox"
                className="mt-0.5"
                aria-label={`Selecionar ${item.propertyLabel} de ${item.subjectLabel}`}
                disabled={!applicable}
                checked={applicable && selected.has(item.id)}
                onChange={() => toggle(item.id)}
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-ink">{advanced ? <code className="code-text">{item.property}</code> : item.propertyLabel}</span>
                  <Badge status={item.status} />
                  {isIgnored && <span className="text-[11px] text-ink-faint">ignorada</span>}
                </div>
                {(item.status === 'divergente' || item.current !== null || item.recommended !== null) && (
                  <p className="break-words text-ink-muted">
                    <span className="text-ink-faint">atual </span>
                    <span className="code-text">{item.current ?? 'ausente'}</span>
                    {item.recommended !== null && item.status !== 'conforme' && (
                      <>
                        <span className="text-ink-faint"> → recomendado </span>
                        <span className="code-text text-ink">{item.recommended}</span>
                      </>
                    )}
                  </p>
                )}
                {advanced && (item.currentRaw !== null || item.recommendedRaw !== null) && (
                  <p className="code-text break-all text-[11px] text-ink-faint">
                    SRD: {item.currentRaw ?? '(ausente)'}
                    {item.recommendedRaw !== null && item.status === 'divergente' ? ` → ${item.recommendedRaw}` : ''}
                  </p>
                )}
                <p className="text-[11px] text-ink-faint">{item.reason}</p>
                {item.blocked && <p className="text-[11px] text-danger">Não aplicável com segurança: {item.blocked}</p>}
              </div>
              <div className="flex shrink-0 flex-col gap-0.5">
                {applicable && (
                  <button type="button" aria-label={`Aplicar ${item.propertyLabel} em ${item.subjectLabel}`} className="focus-ring rounded px-1 text-[11px] text-accent-ink underline" onClick={() => onApplyOne(item)}>
                    Aplicar
                  </button>
                )}
                {item.status !== 'conforme' && item.status !== 'nao-aplicavel' && (
                  <button
                    type="button"
                    aria-label={`${isIgnored ? 'Considerar' : 'Ignorar'} ${item.propertyLabel} em ${item.subjectLabel}`}
                    className="focus-ring rounded px-1 text-[11px] text-ink-muted underline"
                    onClick={() => ignore(item.id, !isIgnored)}
                  >
                    {isIgnored ? 'Considerar' : 'Ignorar'}
                  </button>
                )}
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// ── Column ───────────────────────────────────────────────────────────────────

interface ColumnDetailProps {
  column: ColumnReport
  profile: StandardsProfile
  fieldNames: readonly string[]
  advanced: boolean
  onDecision: (patch: Partial<FieldDecision>) => void
  /** Mostra a Column no desenho (fecha a janela); `null` se ela não tem posição. */
  onLocate: (() => void) | null
  list: ReactNode
}

/** Detalhes de uma Column: classificação, informações do campo e todas as regras com seus valores. */
function ColumnDetail({ column, profile, fieldNames, advanced, onDecision, onLocate, list }: ColumnDetailProps) {
  const { facts, classification } = column
  const title = columnTitle(column)
  const needs = new Set(column.findings.flatMap((item) => item.needs))
  const validation = column.findings.find((item) => item.ruleId === 'column-validation')
  const message = column.findings.find((item) => item.ruleId === 'column-message')
  const templates = templatesForColumn(column, profile)
  const subtitle = [
    classification.category ? CATEGORY_LABELS[classification.category] : 'sem classificação',
    advanced && classification.origin ? ORIGIN_LABELS[classification.origin] : null,
    facts.field?.type ?? null,
    advanced && facts.fieldName && facts.fieldName !== title ? `campo ${facts.fieldName}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <section aria-label={`Column ${title}`} className="space-y-3 p-4" data-standards-column={title}>
      <DetailHeader
        title={title}
        status={column.status}
        subtitle={subtitle}
        action={
          onLocate && (
            <Button size="sm" variant="ghost" onClick={onLocate}>
              <LocateFixed aria-hidden />
              Mostrar no desenho
            </Button>
          )
        }
      />
      <div className="space-y-1.5">
        <h4 className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">Informações do campo</h4>
        {facts.fieldName ? (
          <FieldForm
            fieldName={facts.fieldName}
            classification={classification}
            rule={column.rule}
            targetFamily={column.targetFamily}
            decision={column.decision}
            profile={profile}
            fieldNames={fieldNames}
            advanced={advanced}
            needs={needs}
            showValidation={!!validation && validation.status !== 'nao-aplicavel' && validation.status !== 'conforme'}
            showMessage={!!message && message.status !== 'nao-aplicavel' && message.status !== 'conforme'}
            validationTemplates={templates.validation}
            messageTemplates={templates.messages}
            editable={facts.editable.value}
            onDecision={onDecision}
          />
        ) : (
          <>
            <p className="text-ink-muted">A Column não aponta para um campo de table(...): só as regras gerais se aplicam.</p>
            <Field label="Descrição amigável (TAG)">
              <input className={INPUT} value={column.decision.tag ?? ''} onChange={(event) => onDecision({ tag: event.target.value || undefined })} />
            </Field>
          </>
        )}
      </div>
      <div className="space-y-1.5">
        <h4 className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">Regras</h4>
        {list}
      </div>
    </section>
  )
}

interface FieldFormProps {
  fieldName: string
  classification: Classification
  rule: CategoryRule | null
  targetFamily: EditFamily | null
  decision: FieldDecision
  profile: StandardsProfile
  fieldNames: readonly string[]
  advanced: boolean
  needs: ReadonlySet<string>
  showValidation: boolean
  showMessage: boolean
  validationTemplates: StandardsProfile['validation']['templates']
  messageTemplates: StandardsProfile['validation']['messageTemplates']
  editable: boolean | null
  onDecision: (patch: Partial<FieldDecision>) => void
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className={LABEL}>{label}</span>
      {children}
    </label>
  )
}

function FieldForm(props: FieldFormProps) {
  const { fieldName, classification, rule, targetFamily, decision, profile, fieldNames, advanced, needs, onDecision } = props
  const category = classification.category
  const validation = decision.validation
  const templateId = validation && 'templateId' in validation ? validation.templateId : validation && 'custom' in validation ? '__custom' : ''
  const template = props.validationTemplates.find((item) => item.id === templateId)
  const params = validation && 'params' in validation ? validation.params : {}
  const id = (suffix: string) => `std-${fieldName}-${suffix}`
  return (
    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2" aria-label={`Informações do campo ${fieldName}`} role="group">
      <Field label="Tipo de campo (classificação)">
        <select className={INPUT} value={decision.category ?? ''} onChange={(event) => onDecision({ category: (event.target.value || undefined) as FieldCategory | undefined })}>
          <option value="">{classification.origin && classification.origin !== 'user' && category ? `${CATEGORY_LABELS[category]} (${ORIGIN_LABELS[classification.origin]})` : '— informe —'}</option>
          {classification.candidates.map((candidate) => (
            <option key={candidate} value={candidate}>
              {CATEGORY_LABELS[candidate]}
            </option>
          ))}
        </select>
      </Field>
      {rule && rule.alternatives.length > 0 && (
        <Field label="Estilo de edição">
          <select className={INPUT} value={decision.style ?? ''} onChange={(event) => onDecision({ style: (event.target.value || undefined) as EditFamily | undefined })}>
            <option value="">{FAMILY_LABELS[rule.style]} (recomendado)</option>
            {rule.alternatives.map((family) => (
              <option key={family} value={family}>
                {FAMILY_LABELS[family]}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label="Aceita nulo? (o SRD não informa)">
        <select className={INPUT} value={decision.nullable ?? ''} onChange={(event) => onDecision({ nullable: (event.target.value || undefined) as FieldDecision['nullable'] })}>
          <option value="">— informe —</option>
          <option value="not-null">Não: NOT NULL (obrigatório)</option>
          <option value="null">Sim: aceita nulo</option>
        </select>
      </Field>
      {(needs.has('size') || rule?.limitFromSize) && (
        <Field label="Tamanho da coluna no banco">
          <input
            className={INPUT}
            inputMode="numeric"
            value={decision.size ?? ''}
            placeholder="não informado no SRD"
            onChange={(event) => {
              const value = Number.parseInt(event.target.value, 10)
              onDecision({ size: Number.isInteger(value) && value > 0 ? value : undefined })
            }}
          />
        </Field>
      )}
      {rule?.formatRequired && (
        <Field label="Formato de exibição (Format, não é Edit Mask)">
          <input className={INPUT} list={id('format')} value={decision.format ?? ''} placeholder="escolha ou digite" onChange={(event) => onDecision({ format: event.target.value || undefined })} />
          <datalist id={id('format')}>
            {rule.formatSuggestions.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
        </Field>
      )}
      {targetFamily === 'editmask' && (
        <Field label="Máscara de edição (Edit Mask)">
          <input className={INPUT} list={id('mask')} value={decision.mask ?? ''} placeholder="escolha ou digite" onChange={(event) => onDecision({ mask: event.target.value || undefined })} />
          <datalist id={id('mask')}>
            {(rule?.maskSuggestions ?? []).map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
        </Field>
      )}
      {(category === 'yes-no' || needs.has('checkbox')) && (
        <>
          <Field label="Valor gravado quando marcado">
            <input className={INPUT} value={decision.checkbox?.on ?? ''} onChange={(event) => onDecision({ checkbox: { on: event.target.value, off: decision.checkbox?.off ?? '' } })} />
          </Field>
          <Field label="Valor gravado quando desmarcado">
            <input className={INPUT} value={decision.checkbox?.off ?? ''} onChange={(event) => onDecision({ checkbox: { on: decision.checkbox?.on ?? '', off: event.target.value } })} />
          </Field>
          {decision.checkbox?.on && decision.checkbox.off && (
            <Field label="Estado inicial (Initial)">
              <select className={INPUT} value={decision.initial ?? ''} onChange={(event) => onDecision({ initial: event.target.value || undefined })}>
                <option value="">— escolha —</option>
                <option value={decision.checkbox.on}>Marcado ({decision.checkbox.on})</option>
                <option value={decision.checkbox.off}>Desmarcado ({decision.checkbox.off})</option>
              </select>
            </Field>
          )}
        </>
      )}
      {targetFamily === 'dddw' && (
        <>
          <Field label="DataWindow da lista (dddw.name)">
            <input className={INPUT} value={decision.dddw?.name ?? ''} onChange={(event) => onDecision({ dddw: { ...dddwOf(decision), name: event.target.value } })} />
          </Field>
          <Field label="Coluna EXIBIDA ao usuário (Display Column)">
            <input className={INPUT} value={decision.dddw?.displayColumn ?? ''} onChange={(event) => onDecision({ dddw: { ...dddwOf(decision), displayColumn: event.target.value } })} />
          </Field>
          <Field label="Coluna GRAVADA no campo (Data Column)">
            <input className={INPUT} value={decision.dddw?.dataColumn ?? ''} onChange={(event) => onDecision({ dddw: { ...dddwOf(decision), dataColumn: event.target.value } })} />
          </Field>
          <Field label="Largura da lista em % (opcional)">
            <input
              className={INPUT}
              inputMode="numeric"
              value={decision.dddw?.percentWidth ?? ''}
              onChange={(event) => {
                const value = Number.parseInt(event.target.value, 10)
                onDecision({ dddw: { ...dddwOf(decision), percentWidth: Number.isInteger(value) && value > 0 ? value : undefined } })
              }}
            />
          </Field>
        </>
      )}
      {needs.has('radio-columns') && (
        <Field label="Opções por linha (Column Across)">
          <input
            className={INPUT}
            inputMode="numeric"
            value={decision.radioColumns ?? ''}
            onChange={(event) => {
              const value = Number.parseInt(event.target.value, 10)
              onDecision({ radioColumns: Number.isInteger(value) && value > 0 ? value : undefined })
            }}
          />
        </Field>
      )}
      <Field label="Descrição amigável (TAG)">
        <input className={INPUT} value={decision.tag ?? ''} placeholder="ex.: nome do campo como o usuário entende" onChange={(event) => onDecision({ tag: event.target.value || undefined })} />
      </Field>
      {profile.general.f2Suffix && (
        <Field label="Consulta F2: descrição (só se o campo tem F2)">
          <input className={INPUT} value={decision.f2 ?? ''} onChange={(event) => onDecision({ f2: event.target.value || undefined })} />
        </Field>
      )}
      {props.showValidation && (
        <div className="space-y-1 sm:col-span-2">
          <Field label="Regra de validação">
            <select
              className={INPUT}
              value={templateId}
              onChange={(event) => {
                const value = event.target.value
                if (!value) onDecision({ validation: undefined })
                else if (value === '__custom') onDecision({ validation: { custom: '' } })
                else onDecision({ validation: { templateId: value, params: {} } })
              }}
            >
              <option value="">— escolha a regra do campo —</option>
              {props.validationTemplates.map((item) => (
                <option key={item.id} value={item.id}>
                  {advanced ? `${item.label}: ${item.expression}` : item.label}
                </option>
              ))}
              {advanced && <option value="__custom">Expressão personalizada…</option>}
            </select>
          </Field>
          {template?.params.map((param) => (
            <Field key={param.key} label={param.label}>
              {param.type === 'column' ? (
                <select className={INPUT} value={params[param.key] ?? ''} onChange={(event) => onDecision({ validation: { templateId, params: { ...params, [param.key]: event.target.value } } })}>
                  <option value="">— escolha um campo —</option>
                  {fieldNames.filter((name) => name.toLowerCase() !== fieldName.toLowerCase()).map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <input className={INPUT} value={params[param.key] ?? ''} onChange={(event) => onDecision({ validation: { templateId, params: { ...params, [param.key]: event.target.value } } })} />
              )}
            </Field>
          ))}
          {validation && 'custom' in validation && (
            <Field label="Expressão (texto; não é avaliada)">
              <input className={cn(INPUT, 'code-text')} value={validation.custom} spellCheck={false} onChange={(event) => onDecision({ validation: { custom: event.target.value } })} />
            </Field>
          )}
          {profile.validation.nullableWrapper && decision.nullable === 'null' && (
            <label className="flex items-center gap-1 text-ink-muted">
              <input type="checkbox" checked={!!decision.allowNull} onChange={(event) => onDecision({ allowNull: event.target.checked || undefined })} />
              Aceitar vazio (nulo) além da regra
            </label>
          )}
        </div>
      )}
      {props.showMessage && (
        <div className="space-y-1 sm:col-span-2">
          {props.messageTemplates.length > 0 && (
            <Field label="Modelo de mensagem">
              <select className={INPUT} value={decision.messageTemplateId ?? ''} onChange={(event) => onDecision({ messageTemplateId: event.target.value || undefined })}>
                <option value="">— escolha —</option>
                {props.messageTemplates.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.text}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Mensagem de validação (revise; tem prioridade sobre o modelo)">
            <input className={INPUT} value={decision.message ?? ''} placeholder="diga o campo e o problema" onChange={(event) => onDecision({ message: event.target.value || undefined })} />
          </Field>
        </div>
      )}
      <div className="flex flex-wrap gap-3 sm:col-span-2">
        <label className="flex items-center gap-1 text-ink-muted">
          <input type="checkbox" checked={!!decision.alignmentException} onChange={(event) => onDecision({ alignmentException: event.target.checked || undefined })} />
          Alinhamento é exceção
        </label>
        {category === 'string' && (
          <label className="flex items-center gap-1 text-ink-muted">
            <input type="checkbox" checked={!!decision.preserveCase} onChange={(event) => onDecision({ preserveCase: event.target.checked || undefined })} />
            Preservar maiúsculas e minúsculas
          </label>
        )}
      </div>
      {props.editable === null && <p className="text-[11px] text-ink-faint sm:col-span-2">Editabilidade não verificável no SRD: regras de cor e validação ficam sem conclusão.</p>}
    </div>
  )
}

function dddwOf(decision: FieldDecision) {
  return { name: '', displayColumn: '', dataColumn: '', ...decision.dddw }
}

// ── Nova Column ──────────────────────────────────────────────────────────────

interface NewColumnSectionProps {
  fields: readonly DataField[]
  profile: StandardsProfile
  decisions: Decisions
  fieldNames: readonly string[]
  advanced: boolean
  value: number | null
  onChange: (fieldIndex: number | null) => void
  onDecision: (fieldName: string, patch: Partial<FieldDecision>) => void
  onInsert: (fieldIndex: number) => void
  armed: number | null
}

function NewColumnSection({ fields, profile, decisions, fieldNames, advanced, value, onChange, onDecision, onInsert, armed }: NewColumnSectionProps) {
  const field = value !== null ? fields.find((item) => item.index === value) : undefined
  const name = field?.name ?? null
  const decision = (name && own(decisions.fields, name.toLowerCase())) || {}
  const kind = dataKindOf(field?.type ?? null).kind
  const classification = field ? classify({ fieldName: name, dataKind: kind, family: null }, decision.category, profile) : null
  const rule = classification?.category ? (profile.categories[classification.category] ?? null) : null
  const target = rule ? (decision.style && rule.alternatives.includes(decision.style) ? decision.style : rule.style) : null
  const templateKind = templateKindOf(kind)
  return (
    <section aria-label="Nova Column com padrão" className="space-y-1.5 rounded border border-dashed border-line-strong p-2">
      <h3 className="font-medium text-ink">Nova Column com padrão</h3>
      <p className="text-ink-muted">Escolha o campo, informe o tipo e o que faltar; a Column nasce com o padrão do perfil. O que depender de informação ausente fica para revisão.</p>
      <Field label="Campo da fonte de dados">
        <select className={INPUT} value={value ?? ''} onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)}>
          <option value="">— escolha —</option>
          {fields.map((item) => (
            <option key={item.id} value={item.index} disabled={!item.name}>
              {item.name ?? `campo ${item.index}`} {item.type ? `(${item.type})` : ''}
              {item.usages.length > 0 ? ' · já representado' : ''}
            </option>
          ))}
        </select>
      </Field>
      {field && name && classification && (
        <>
          <FieldForm
            fieldName={name}
            classification={classification}
            rule={rule}
            targetFamily={target}
            decision={decision}
            profile={profile}
            fieldNames={fieldNames}
            advanced={advanced}
            needs={new Set()}
            showValidation
            showMessage
            validationTemplates={templatesFor(profile.validation.templates, templateKind)}
            messageTemplates={templatesFor(profile.validation.messageTemplates, templateKind)}
            editable={true}
            onDecision={(patch) => onDecision(name, patch)}
          />
          <Button size="sm" variant={armed === field.index ? 'primary' : 'secondary'} onClick={() => onInsert(field.index)}>
            <MousePointerClick aria-hidden />
            {armed === field.index ? 'Clique no desenho para posicionar' : 'Escolher posição no desenho'}
          </Button>
        </>
      )}
    </section>
  )
}

// ── Prévia ───────────────────────────────────────────────────────────────────

function describeChange(change: PlannedChange): string {
  switch (change.kind) {
    case 'control':
      return `${change.name}=${change.raw}`
    case 'table':
      return `table(column ${change.fieldIndex}): ${change.name}=${change.raw}`
    case 'style':
      return `recriar a Column como ${FAMILY_LABELS[change.family]}: ${change.values.map((value) => `${value.name}=${value.raw}`).join(' ')}`
  }
}

function PreviewDialog({ findings, advanced, onCancel, onConfirm }: { findings: readonly Finding[] | null; advanced: boolean; onCancel: () => void; onConfirm: () => void }) {
  const open = findings !== null
  const styleChanges = findings?.filter((item) => item.change?.kind === 'style').length ?? 0
  // Mesma contagem da aplicação: alterações repetidas (Columns do mesmo campo) contam uma vez.
  const count = findings ? ordered(findings.flatMap((item) => (item.change ? [item.change] : []))).length : 0
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      {open && (
        <DialogContent title="Aplicar padrões" className="sm:max-w-xl">
          <div className="max-h-[60vh] space-y-2 overflow-auto px-4 py-3 text-xs">
            <h2 className="text-sm font-medium text-ink">Revisar antes de aplicar</h2>
            <p className="text-ink-muted">
              {count} {count === 1 ? 'alteração será aplicada' : 'alterações serão aplicadas'} ao documento de trabalho numa única operação (Ctrl+Z desfaz tudo). O
              arquivo original não muda.
            </p>
            {styleChanges > 0 && (
              <p className="text-warning">
                {styleChanges} {styleChanges === 1 ? 'Column será recriada' : 'Columns serão recriadas'} com outro estilo de edição: os atributos do estilo anterior saem; a aceitação pelo PowerBuilder depende da V-01.
              </p>
            )}
            <table className="w-full border-collapse" aria-label="Alterações">
              <thead>
                <tr className="text-left text-ink-faint">
                  <th className="py-1 pr-2 font-normal">Elemento</th>
                  <th className="py-1 pr-2 font-normal">Propriedade</th>
                  <th className="py-1 pr-2 font-normal">Antes</th>
                  <th className="py-1 font-normal">Depois</th>
                </tr>
              </thead>
              <tbody>
                {findings.map((item) => (
                  <tr key={item.id} className="border-t border-line align-top">
                    <td className="py-1 pr-2 text-ink">{item.subjectLabel}</td>
                    <td className="py-1 pr-2">{advanced ? <code className="code-text">{item.property}</code> : item.propertyLabel}</td>
                    <td className="code-text break-all py-1 pr-2 text-ink-muted">{item.current ?? 'ausente'}</td>
                    <td className="code-text break-all py-1 text-ink">
                      {item.recommended}
                      {advanced && item.change && <span className="block text-[11px] text-ink-faint">{describeChange(item.change)}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2 border-t px-4 py-3">
            <Button variant="secondary" onClick={onCancel} autoFocus>
              <Undo2 aria-hidden />
              Voltar
            </Button>
            <Button variant="primary" onClick={onConfirm}>
              Aplicar {count} {count === 1 ? 'alteração' : 'alterações'}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  )
}
