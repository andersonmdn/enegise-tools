import { useMemo, useRef, useState, type ReactNode } from 'react'
import { CheckCheck, Download, FileUp, ListChecks, MousePointerClick, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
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

type SrdTree = Editor['tree']

/**
 * Aba "Padrões": analisa o documento de trabalho com o perfil carregado, mostra o resumo, a
 * classificação de cada Column e as recomendações, e aplica só o que o usuário escolher, numa
 * única operação do histórico. Nenhuma regra mora aqui: tudo vem de `standards/`.
 *
 * O perfil e as informações informadas ficam só na memória da aba; fechar o arquivo os descarta.
 */

interface StandardsPanelProps {
  document: LabDocument
  tree: SrdTree
  original: SrdTree
  detail: 'simple' | 'advanced'
  state: StandardsState
  onStateChange: (next: StandardsState) => void
  /** Só esta Column (nome), aberta por "Aplicar padrão à Column". */
  onlyColumn: string | null
  onShowAll: () => void
  onApply: (changes: readonly PlannedChange[], label: string) => CommitResult
  onSelect: (id: string) => void
  /** Arma a inserção de Column com padrão para o campo; a posição é escolhida no desenho. */
  onInsertColumn: (fieldIndex: number) => void
  insertArmed: number | null
}

const STATUS_STYLE: Record<FindingStatus, string> = {
  conforme: 'border-success/40 text-success',
  divergente: 'border-warning/50 text-warning',
  'requer-informacao': 'border-accent/50 text-accent-ink',
  'nao-verificavel': 'border-line-strong text-ink-muted',
  'nao-aplicavel': 'border-line text-ink-faint',
}

const EMPTY: ReadonlySet<string> = new Set()

const ACTIONABLE: ReadonlySet<FindingStatus> = new Set(['divergente', 'requer-informacao', 'nao-verificavel'])

const INPUT = 'focus-ring h-7 w-full min-w-0 rounded border border-line bg-surface px-2 text-xs text-ink coarse:h-10'
const LABEL = 'block text-[11px] text-ink-faint'

function Badge({ status }: { status: FindingStatus }) {
  return <span className={cn('inline-flex shrink-0 rounded border px-1.5 text-[11px] font-medium', STATUS_STYLE[status])}>{STATUS_LABELS[status]}</span>
}

function clean(decision: FieldDecision): FieldDecision {
  return Object.fromEntries(Object.entries(decision).filter(([, value]) => value !== undefined && value !== '')) as FieldDecision
}

export function StandardsPanel(props: StandardsPanelProps) {
  const { document, tree, original, detail, state, onStateChange, onlyColumn } = props
  const { profile, decisions, ignored } = state
  const advanced = detail === 'advanced'
  // A seleção vale para a árvore em que foi feita: aplicar, desfazer ou outra edição a descarta.
  const [picked, setPicked] = useState<{ readonly tree: SrdTree; readonly ids: ReadonlySet<string> }>({ tree, ids: new Set() })
  const selected: ReadonlySet<string> = picked.tree === tree ? picked.ids : EMPTY
  const setSelected = (change: ReadonlySet<string> | ((current: ReadonlySet<string>) => ReadonlySet<string>)) =>
    setPicked((current) => {
      const base = current.tree === tree ? current.ids : EMPTY
      return { tree, ids: typeof change === 'function' ? change(base) : change }
    })
  const [preview, setPreview] = useState<readonly Finding[] | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<string | null>(null)
  const [newField, setNewField] = useState<number | null>(null)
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
  const setDecision = (fieldName: string, patch: Partial<FieldDecision>) => {
    const key = fieldName.toLowerCase()
    const current = own(decisions.fields, key) ?? {}
    update({ decisions: { ...decisions, fields: { ...decisions.fields, [key]: clean({ ...current, ...patch }) } } })
  }
  const toggle = (id: string) => setSelected((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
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
    setOutcome(result.ok ? `${changes.length} ${changes.length === 1 ? 'alteração aplicada' : 'alterações aplicadas'} numa única operação (Ctrl+Z desfaz tudo)` : `Nada foi aplicado: ${result.error}`)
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
  const generalPending = general.some((item) => item.status === 'divergente' || item.status === 'requer-informacao' || item.status === 'nao-verificavel')
  const percentage = s.columns > 0 && s.naoVerificaveis === 0 && s.requerInformacao === 0 && !generalPending ? Math.round((s.conformes / s.columns) * 100) : null
  const chosen = all.filter((item) => selected.has(item.id) && isSafe(item))

  return (
    <div className="space-y-3 p-3 text-xs" data-standards-panel>
      <section aria-label="Perfil de padrões" className="space-y-1.5 rounded border border-line p-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-ink-faint">Perfil</span>
          <span className="font-medium text-ink">{profile.name}</span>
        </div>
        {profile.description && <p className="text-ink-muted">{profile.description}</p>}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
            <FileUp aria-hidden />
            Carregar perfil (JSON)
          </Button>
          <Button size="sm" variant="ghost" onClick={() => downloadBlob(new Blob([profileToJson(profile)], { type: 'application/json' }), `${profile.id}.json`)}>
            <Download aria-hidden />
            Exportar perfil
          </Button>
          {profile !== DEMO_PROFILE && (
            <Button size="sm" variant="ghost" onClick={() => update({ profile: DEMO_PROFILE, ignored: new Set() })}>
              Usar demonstração
            </Button>
          )}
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
        </div>
        {profileError && (
          <p role="alert" className="text-danger">
            Perfil recusado: {profileError}
          </p>
        )}
        <p className="text-[11px] text-ink-faint">O perfil é lido só nesta aba: nada é enviado nem guardado no navegador.</p>
      </section>

      {onlyColumn && (
        <div className="flex items-center justify-between gap-2 rounded border border-accent/40 bg-accent/5 px-2 py-1.5">
          <span>
            Somente a Column <code className="code-text">{onlyColumn}</code>
          </span>
          <Button size="sm" variant="ghost" onClick={props.onShowAll}>
            Ver todas
          </Button>
        </div>
      )}

      <section aria-label="Resumo da conformidade" className="space-y-1">
        <h3 className="text-[11px] font-medium uppercase tracking-wide text-ink-faint">Resumo</h3>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {(
            [
              ['Columns analisadas', s.columns],
              ['Conformes', s.conformes],
              ['Com divergências', s.divergentes],
              ['Requerem informação', s.requerInformacao],
              ['Não verificáveis', s.naoVerificaveis],
              ['Regras não aplicáveis', s.regrasNaoAplicaveis],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-2">
              <dt className="text-ink-muted">{label}</dt>
              <dd className="font-medium tabular-nums text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="text-[11px] text-ink-faint">
          {percentage !== null
            ? `${percentage}% das Columns conformes.`
            : 'Percentual não calculado: há regras que não puderam ser verificadas ou que dependem de informação.'}
        </p>
      </section>

      <p role="status" className={cn('rounded border border-line bg-raised px-2 py-1.5 text-ink', !outcome && 'sr-only')}>
        {outcome}
      </p>

      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-1.5 border-y bg-surface py-1.5">
        <Button size="sm" variant="secondary" disabled={safe.length === 0} onClick={() => setSelected(new Set(safe.map((item) => item.id)))}>
          <CheckCheck aria-hidden />
          Selecionar seguras ({safe.length})
        </Button>
        <Button size="sm" variant="primary" disabled={chosen.length === 0} onClick={() => setPreview(chosen)}>
          <ListChecks aria-hidden />
          Revisar e aplicar ({chosen.length})
        </Button>
        <label className="ml-auto flex items-center gap-1 text-ink-muted">
          <input type="checkbox" checked={showAll} onChange={(event) => setShowAll(event.target.checked)} />
          Mostrar conformes
        </label>
      </div>

      {!onlyColumn && general.length > 0 && (
        <section aria-label="DataWindow e Texts" className="space-y-1.5 rounded border border-line p-2">
          <h3 className="font-medium text-ink">DataWindow e Texts</h3>
          {report.presentation !== 'grid' && (
            <label className="block">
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
          <FindingList findings={general} {...{ showAll, advanced, selected, ignored, toggle, ignore }} onApplyOne={(item) => setPreview([item])} onSelect={props.onSelect} />
        </section>
      )}

      {columns.length === 0 && <p className="text-ink-muted">{onlyColumn ? 'A Column não foi encontrada no documento.' : 'O documento não tem Columns.'}</p>}
      {columns.map((column) => (
        <ColumnCard
          key={column.element.id}
          column={column}
          open={!!onlyColumn || column.status === 'divergente' || column.status === 'requer-informacao'}
          profile={profile}
          fieldNames={fieldNames}
          onDecision={(patch) => {
            const key = decisionKey(column.facts.fieldName, column.element.name)
            if (key) setDecision(key, patch)
          }}
          list={<FindingList findings={column.findings} {...{ showAll, advanced, selected, ignored, toggle, ignore }} onApplyOne={(item) => setPreview([item])} onSelect={props.onSelect} />}
          advanced={advanced}
        />
      ))}

      {!onlyColumn && (
        <NewColumnSection
          fields={fields}
          profile={profile}
          decisions={decisions}
          fieldNames={fieldNames}
          advanced={advanced}
          value={newField}
          onChange={setNewField}
          onDecision={setDecision}
          onInsert={props.onInsertColumn}
          armed={props.insertArmed}
        />
      )}

      <PreviewDialog findings={preview} advanced={advanced} onCancel={() => setPreview(null)} onConfirm={() => preview && apply(preview)} />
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
  onSelect: (id: string) => void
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

interface ColumnCardProps {
  column: ColumnReport
  open: boolean
  profile: StandardsProfile
  fieldNames: readonly string[]
  onDecision: (patch: Partial<FieldDecision>) => void
  list: ReactNode
  advanced: boolean
}

function ColumnCard({ column, open, profile, fieldNames, onDecision, list, advanced }: ColumnCardProps) {
  const { facts, classification } = column
  const title = column.element.name ?? facts.fieldName ?? column.element.id
  const needs = new Set(column.findings.flatMap((item) => item.needs))
  const validation = column.findings.find((item) => item.ruleId === 'column-validation')
  const message = column.findings.find((item) => item.ruleId === 'column-message')
  const templates = templatesForColumn(column, profile)
  return (
    <details open={open} className="rounded border border-line" data-standards-column={title}>
      <summary className="flex cursor-pointer flex-wrap items-center gap-1.5 px-2 py-1.5">
        <span className="font-medium text-ink">{title}</span>
        <Badge status={column.status} />
        <span className="text-ink-faint">
          {classification.category ? CATEGORY_LABELS[classification.category] : 'sem classificação'}
          {facts.field?.type ? ` · ${facts.field.type}` : ''}
        </span>
      </summary>
      <div className="space-y-2 border-t px-2 py-2">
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
        {list}
      </div>
    </details>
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
