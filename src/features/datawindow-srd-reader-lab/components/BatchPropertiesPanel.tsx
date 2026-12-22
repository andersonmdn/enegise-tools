import { useId, useState } from 'react'
import { Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { batchFieldsOf, GROUP_LABELS, GROUP_ORDER, type BatchField } from '../edit/properties'
import { elementTitle } from '../model/labels'
import type { LabElement } from '../model/types'
import type { CommitResult } from '../use-editor'

interface BatchPropertiesPanelProps {
  elements: readonly LabElement[]
  /** Aplica o valor a todos os elementos do campo, numa operação só; tudo ou nada. */
  onApply: (field: BatchField, value: string) => CommitResult
  /** Volta à seleção individual. */
  onSelectOne: (id: string) => void
}

const INPUT =
  'focus-ring h-7 w-full min-w-0 rounded border border-line bg-surface px-1.5 text-[13px] text-ink tabular-nums placeholder:italic placeholder:text-ink-faint aria-[invalid=true]:border-danger coarse:h-10'

/**
 * Propriedades de vários controles ao mesmo tempo. Só aparecem as compatíveis com todos os tipos
 * selecionados (catálogo central em `edit/properties.ts`). Valores diferentes aparecem como
 * "Valores mistos"; um valor novo vale para todos e é incluído onde o atributo falta, se o
 * catálogo permitir. A aplicação é transacional: se um elemento recusar, nenhum muda.
 */
export function BatchPropertiesPanel({ elements, onApply, onSelectOne }: BatchPropertiesPanelProps) {
  const { fields, reason } = batchFieldsOf(elements)
  return (
    <div className="pb-4">
      <div className="border-b px-4 py-2.5">
        <p className="text-xs text-ink-faint">Seleção múltipla</p>
        <h3 className="font-medium text-ink">{elements.length} elementos selecionados</h3>
        <p className="mt-0.5 text-xs text-ink-muted">Uma alteração aqui vale para todos e é desfeita de uma vez (Ctrl+Z).</p>
      </div>

      {reason ? (
        <p role="note" className="px-4 py-3 text-sm text-ink-muted">
          Nenhuma propriedade pode ser alterada em conjunto: {reason}. Escolha um elemento abaixo para editá-lo individualmente.
        </p>
      ) : (
        GROUP_ORDER.map((group) => {
          const inGroup = fields.filter((field) => field.entry.group === group)
          if (inGroup.length === 0) return null
          return (
            <section key={group} aria-label={GROUP_LABELS[group]} className="border-b py-1.5">
              <h4 className="px-3 pb-0.5 text-xs font-medium text-ink-muted">{GROUP_LABELS[group]}</h4>
              {inGroup.map((field) => (
                <BatchFieldRow key={`${field.entry.name}:${field.entries.map((entry) => `${entry.element.id}=${entry.raw}`).join('|')}`} field={field} onApply={onApply} />
              ))}
            </section>
          )
        })
      )}

      <details className="px-4 pt-3">
        <summary className="focus-ring cursor-pointer rounded text-sm font-medium text-ink">Elementos selecionados</summary>
        <ul className="mt-1 space-y-0.5">
          {elements.map((element) => (
            <li key={element.id}>
              <button type="button" onClick={() => onSelectOne(element.id)} className="focus-ring rounded text-sm text-accent-ink underline">
                {elementTitle(element)}
              </button>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}

function BatchFieldRow({ field, onApply }: { field: BatchField; onApply: BatchPropertiesPanelProps['onApply'] }) {
  const { entry } = field
  const [draft, setDraft] = useState(field.common ?? '')
  const [error, setError] = useState<string | null>(null)
  const errorId = useId()
  const placeholder = field.mixed ? 'Valores mistos' : field.common === null ? 'ausente' : undefined

  function apply(value: string) {
    if (value.trim() === '' || value === (field.common ?? '')) return
    const result = onApply(field, value)
    setError(result.ok ? null : result.error)
  }

  return (
    <div className="px-3 py-1" data-batch-property={entry.name}>
      <div className="flex items-start gap-2">
        <span className="w-28 shrink-0 break-words pt-1.5 text-xs text-ink-faint" title={entry.name}>
          {entry.label}
        </span>
        <div className="min-w-0 flex-1">
          {field.blocked ? (
            <span className="flex items-start gap-1 pt-1 text-[11px] text-ink-faint">
              <Lock aria-hidden className="mt-0.5 size-3 shrink-0" />
              {field.blocked}
            </span>
          ) : entry.editor === 'switch' ? (
            <div className="flex flex-wrap items-center gap-1 pt-0.5" role="group" aria-label={entry.label}>
              {(['1', '0'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={!field.mixed && field.common === value}
                  onClick={() => apply(value)}
                  className={cn(
                    'focus-ring h-6 rounded border px-2 text-[12px] coarse:h-10',
                    !field.mixed && field.common === value ? 'border-accent bg-accent/15 text-ink' : 'border-line text-ink-muted hover:text-ink',
                  )}
                >
                  {value === '1' ? 'Sim' : 'Não'}
                </button>
              ))}
              {field.mixed && <span className="text-[11px] italic text-ink-faint">Valores mistos</span>}
            </div>
          ) : (
            <input
              aria-label={entry.label}
              aria-invalid={error !== null}
              aria-describedby={error ? errorId : undefined}
              value={draft}
              placeholder={placeholder}
              spellCheck={false}
              inputMode={entry.editor === 'integer' ? 'numeric' : undefined}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={(event) => apply(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  apply(event.currentTarget.value)
                }
                if (event.key === 'Escape') {
                  event.stopPropagation()
                  setDraft(field.common ?? '')
                  setError(null)
                }
              }}
              className={INPUT}
            />
          )}
          {!field.blocked && field.absentCount > 0 && (
            <span className="block text-[11px] text-ink-faint">
              Ausente em {field.absentCount} de {field.entries.length}: será incluído neles ao aplicar
            </span>
          )}
          {!field.blocked && entry.restriction && field.absentCount > 0 && <span className="block text-[11px] text-warning">{entry.restriction}</span>}
          {error && (
            <span id={errorId} role="alert" className="block text-[11px] text-danger">
              {error}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
