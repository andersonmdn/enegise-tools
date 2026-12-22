import { Columns3 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { DataField } from '../model/fields'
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
  onInsert: (field: DataField) => void
  /** Seleciona a definição (coluna de `table`) ou um objeto visual. */
  onSelect: (id: string) => void
  onUnavailable: (field: DataField, reason: string) => void
}

/**
 * Campos da fonte de dados (`table(column=...)`), ao lado da estrutura, como a lista de colunas do
 * painter. Só leitura: inserir cria apenas o objeto visual ligado ao campo (RN-04); a definição,
 * a SQL e a ordem dos campos nunca mudam aqui.
 */
export function FieldsPanel({ fields, elementsById, insertProblem, activeIndex, selectedId, onInsert, onSelect, onUnavailable }: FieldsPanelProps) {
  if (fields.length === 0) {
    return (
      <p className="p-4 text-sm text-ink-muted">
        O documento não tem table(...) com colunas: não há campos da fonte de dados para inserir.
      </p>
    )
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto p-2" aria-label="Campos da fonte de dados" role="region">
      <p className="px-2 pb-2 text-xs text-ink-muted">
        Campos de table(...), na ordem do arquivo, com a quantidade de objetos visuais (Column) de cada um. Inserir cria só um
        objeto visual com o id do campo, também para um campo já representado (nome próprio, como campo_1); SQL e definições não
        mudam.
      </p>
      <ul className="space-y-1">
        {fields.map((field) => {
          const problem = insertProblem(field)
          const active = activeIndex === field.index
          const label = field.name ?? `campo ${field.index}`
          return (
            <li
              key={field.id}
              data-field={field.index}
              className={cn('rounded border px-2 py-1.5', active ? 'border-accent bg-accent/10' : 'border-transparent hover:border-line')}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelect(field.id)}
                    aria-current={selectedId === field.id || undefined}
                    className="focus-ring code-text block max-w-full truncate rounded text-left text-sm text-ink hover:underline aria-[current=true]:font-semibold"
                    title={`Ver a definição de ${label}`}
                  >
                    {label}
                  </button>
                  <p className="text-[11px] text-ink-faint">
                    id {field.index} · {field.type ?? 'tipo não informado'}
                  </p>
                </div>
                <span
                  data-testid="field-usage-count"
                  title={`${field.usages.length} ${field.usages.length === 1 ? 'objeto visual' : 'objetos visuais'} no layout`}
                  className={cn(
                    'mt-0.5 shrink-0 rounded px-1.5 text-[11px] tabular-nums',
                    field.usages.length === 0 ? 'text-ink-faint' : field.usages.length > 1 ? 'bg-accent/15 text-ink' : 'bg-raised text-ink-muted',
                  )}
                >
                  {field.usages.length}×<span className="sr-only"> {field.usages.length === 1 ? 'objeto visual' : 'objetos visuais'}</span>
                </span>
                <Button
                  variant="ghost"
                  size="icon"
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
                  className={cn('size-7 shrink-0 coarse:size-11', active && 'bg-line text-ink', problem && 'opacity-40 hover:bg-transparent')}
                >
                  <Columns3 aria-hidden />
                </Button>
              </div>
              {field.usages.length === 0 ? (
                <p className="mt-0.5 text-[11px] text-ink-muted">Não usado no layout</p>
              ) : (
                <p className="mt-0.5 text-[11px] text-ink-muted">
                  No layout ({field.usages.length}):{' '}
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
