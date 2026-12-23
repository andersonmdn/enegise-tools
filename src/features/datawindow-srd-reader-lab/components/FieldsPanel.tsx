import { Plus } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fieldTypeLabel, type DataField } from '../model/fields'
import { elementTitle } from '../model/labels'
import type { LabElement } from '../model/types'

interface FieldsPanelProps {
  fields: readonly DataField[]
  elementsById: ReadonlyMap<string, LabElement>
  /** Por que não se pode inserir Column para o campo, ou `null`. */
  insertProblem: (field: DataField) => string | null
  /** Campo da ferramenta de inserção ativa. */
  activeIndex: number | null
  selectedId: string | null
  /** Mostra também o `id` e o tipo como estão no SRD, e o acesso à definição. */
  technical?: boolean
  onInsert: (field: DataField) => void
  /** Seleciona a definição (coluna de `table`) ou um objeto visual. */
  onSelect: (id: string) => void
  onUnavailable: (field: DataField, reason: string) => void
}

const usageText = (count: number) => (count === 0 ? 'Não usado no layout' : count === 1 ? 'Usado 1 vez no layout' : `Usado ${count} vezes no layout`)

/**
 * Campos de dados da fonte (`table(column=...)`), na ordem do arquivo: nome, tipo em texto e
 * quantas vezes cada um aparece no layout. Ícones só acompanham textos. Só leitura: inserir cria
 * apenas o objeto visual ligado ao campo (RN-04); a definição, a SQL e a ordem dos campos nunca
 * mudam aqui. Com os itens técnicos, mostra também o `id` e o tipo do SRD.
 */
export function FieldsPanel({ fields, elementsById, insertProblem, activeIndex, selectedId, technical = false, onInsert, onSelect, onUnavailable }: FieldsPanelProps) {
  if (fields.length === 0) {
    return <p className="p-4 text-sm text-ink-muted">Este DataWindow não tem campos de dados para inserir.</p>
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto p-2" aria-label="Campos de dados" role="region">
      <p className="px-2 pb-2 text-xs text-ink-muted">
        Campos que o DataWindow recebe da fonte de dados. &ldquo;Inserir&rdquo; coloca o campo no layout; a consulta e a definição dos
        campos não mudam.
      </p>
      <ul className="space-y-1">
        {fields.map((field) => {
          const problem = insertProblem(field)
          const active = activeIndex === field.index
          const label = field.name ?? `campo ${field.index}`
          const unused = field.usages.length === 0
          return (
            <li
              key={field.id}
              data-field={field.index}
              className={cn('rounded border px-2 py-1.5', active ? 'border-accent bg-accent/10' : 'border-transparent hover:border-line')}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  {technical ? (
                    <button
                      type="button"
                      onClick={() => onSelect(field.id)}
                      aria-current={selectedId === field.id || undefined}
                      className="focus-ring block max-w-full truncate rounded text-left text-sm text-ink hover:underline aria-[current=true]:font-semibold"
                      title={`Ver a definição de ${label}`}
                    >
                      {label}
                    </button>
                  ) : (
                    <p className="truncate text-sm text-ink">{label}</p>
                  )}
                  <p className="text-[11px] text-ink-muted">
                    {fieldTypeLabel(field.type) ?? 'Tipo não informado'}
                    {technical && <span className="code-text text-ink-faint"> · id {field.index}{field.type ? ` · ${field.type}` : ''}</span>}
                  </p>
                  <p data-testid="field-usage-count" data-count={field.usages.length} className={cn('text-[11px]', unused ? 'italic text-ink-faint' : 'text-ink-muted')}>
                    {usageText(field.usages.length)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={field.usages.length > 0 ? `Inserir outro objeto de ${label} no layout` : `Inserir ${label} no layout`}
                  aria-pressed={active}
                  aria-disabled={problem !== null || undefined}
                  title={
                    problem
                      ? `Inserir: indisponível, ${problem}`
                      : field.usages.length > 0
                        ? `Inserir outro objeto visual de ${label} (copia o estilo do objeto existente; nome próprio)`
                        : `Inserir ${label} no layout (clique ou arraste numa banda)`
                  }
                  onClick={() => (problem ? onUnavailable(field, problem) : onInsert(field))}
                  className={cn(
                    'focus-ring inline-flex h-7 shrink-0 items-center gap-1 rounded border border-line px-1.5 text-xs text-ink-muted hover:bg-raised hover:text-ink coarse:h-11',
                    active && 'border-accent bg-accent/15 text-ink',
                    problem && 'opacity-40 hover:bg-transparent',
                  )}
                >
                  <Plus aria-hidden className="size-3.5" />
                  Inserir
                </button>
              </div>
              {field.usages.length > 0 && (
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  {field.usages.map((id, index) => {
                    const element = elementsById.get(id)
                    return (
                      <span key={id}>
                        {index > 0 && ', '}
                        <button type="button" onClick={() => onSelect(id)} className="focus-ring rounded text-accent-ink underline">
                          {element ? `${elementTitle(element)}${element.band ? ` (${element.band})` : ''}` : id}
                        </button>
                      </span>
                    )
                  })}
                </p>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
