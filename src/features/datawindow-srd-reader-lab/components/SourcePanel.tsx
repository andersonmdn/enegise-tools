import { useEffect, useId, useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { elementTitle, READING_LABELS } from '../model/labels'
import { excerpt, type Excerpt } from '../model/source'
import { splitExpression } from '../model/values'
import type { LabElement, LabSource, SourceSpan } from '../model/types'

interface SourcePanelProps {
  source: LabSource
  element: LabElement | null
  /** Posição em `element.attrs` do atributo em destaque. */
  focusedAttr: number | null
  onFocusAttr: (index: number | null) => void
}

/** Janela máxima mostrada de uma instrução longa, em caracteres. O arquivo não é alterado. */
export const SOURCE_WINDOW = 20_000
const COUNT = new Intl.NumberFormat('pt-BR')

/**
 * Origem no SRD: o texto exato do arquivo decodificado em volta da instrução selecionada, com a
 * instrução e o atributo em destaque. Só texto, renderizado pelo React: nada é interpretado como
 * HTML nem executado.
 */
export function SourcePanel({ source, element, focusedAttr, onFocusAttr }: SourcePanelProps) {
  const selectId = useId()
  const focusRef = useRef<HTMLElement>(null)
  const span = element?.span ?? null
  const attr = element?.attrs && focusedAttr !== null ? (element.attrs[focusedAttr] ?? null) : null
  const focus = attr?.span ?? null
  const parts = attr ? splitExpression(attr) : null
  const shown = useMemo(
    () => (source.status === 'exact' && span ? excerpt(source.index, span, focus, SOURCE_WINDOW) : null),
    [source, span, focus],
  )

  useEffect(() => {
    focusRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [shown])

  if (!element) return <p className="p-4 text-ink-muted">Selecione um elemento para ver a instrução de onde ele veio.</p>
  if (source.status === 'unavailable') {
    return (
      <p role="note" className="p-4 text-ink-muted">
        Posições de origem indisponíveis: {source.reason}. O laboratório não estima linhas nem trechos.
      </p>
    )
  }
  if (!span || !shown) {
    return (
      <p role="note" className="p-4 text-ink-muted">
        Sem posição de origem para {elementTitle(element)}.
      </p>
    )
  }

  // Primeira parte destacada do atributo: é para ela que a janela rola.
  const firstFocus = firstFocusKey(shown.lines)
  return (
    <div className="space-y-3 p-4">
      <div>
        <h3 className="break-words text-base font-semibold text-ink">{elementTitle(element)}</h3>
        <p className="text-sm text-ink-muted">{describeSpan(span)}</p>
      </div>

      {element.attrs && element.attrs.length > 0 && (
        <div className="space-y-1">
          <label htmlFor={selectId} className="text-sm text-ink-muted">
            Destacar atributo
          </label>
          <select
            id={selectId}
            value={focusedAttr ?? ''}
            onChange={(event) => onFocusAttr(event.target.value === '' ? null : Number(event.target.value))}
            className="focus-ring h-8 w-full rounded-md border border-line bg-surface px-2 text-sm text-ink coarse:h-11"
          >
            <option value="">Nenhum (instrução inteira)</option>
            {element.attrs.map((item, index) => (
              <option key={index} value={index}>
                {item.name}
                {item.span ? ` — linha ${COUNT.format(item.span.line)}, coluna ${COUNT.format(item.span.column)}` : ''}
              </option>
            ))}
          </select>
          {attr && (
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 text-sm">
              <dt className="text-ink-muted">No arquivo</dt>
              <dd className="code-text max-h-24 overflow-auto whitespace-pre-wrap break-all text-ink">{attr.raw}</dd>
              <dt className="text-ink-muted">Na leitura</dt>
              <dd className="code-text max-h-24 overflow-auto whitespace-pre-wrap break-all text-ink">
                {parts ? `padrão: ${parts.defaultValue} · expressão: ${parts.expression}` : attr.value}{' '}
                <span className="font-sans text-xs text-ink-faint">({READING_LABELS[attr.reading]})</span>
              </dd>
            </dl>
          )}
        </div>
      )}

      <p className="text-xs text-ink-faint">
        Texto exato do arquivo decodificado, sem alteração. Destaque claro: a instrução; destaque forte: o atributo
        escolhido. Colunas contam caracteres UTF-16 do texto decodificado.
      </p>
      {shown.cutBefore && <CutNotice where="antes" />}
      <div
        role="region"
        aria-label="Trecho do SRD"
        tabIndex={0}
        className="focus-ring max-h-[28rem] overflow-auto rounded border border-line bg-raised py-1 font-mono text-xs leading-5"
      >
        {shown.lines.map((line) => (
          <div key={line.number} className="flex">
            <span aria-hidden className="w-12 shrink-0 select-none pr-2 text-right tabular-nums text-ink-faint">
              {line.number}
            </span>
            <span className="min-w-0 whitespace-pre-wrap break-all pr-2">
              {line.parts.map((part, index) => {
                if (part.kind === 'context') {
                  return (
                    <span key={index} className="text-ink-faint">
                      {part.text}
                    </span>
                  )
                }
                const first = `${line.number}:${index}` === firstFocus
                return (
                  <mark
                    key={index}
                    data-source-part={part.kind}
                    ref={first ? (node) => void (focusRef.current = node) : undefined}
                    className={cn('text-ink', part.kind === 'focus' ? 'rounded-sm bg-accent/35' : 'bg-accent/10')}
                  >
                    {part.text}
                  </mark>
                )
              })}
            </span>
          </div>
        ))}
      </div>
      {shown.cutAfter && <CutNotice where="depois" />}
      {(shown.cutBefore || shown.cutAfter) && (
        <p className="text-xs text-ink-faint">
          Instrução longa: mostrados {COUNT.format(shown.shown)} de {COUNT.format(shown.total)} caracteres das suas
          linhas, em volta do destaque. Escolha um atributo para mover a janela.
        </p>
      )}
    </div>
  )
}

function firstFocusKey(lines: Excerpt['lines']): string | null {
  for (const line of lines) {
    const index = line.parts.findIndex((part) => part.kind === 'focus')
    if (index >= 0) return `${line.number}:${index}`
  }
  return null
}

function describeSpan(span: SourceSpan): string {
  const start = `linha ${COUNT.format(span.line)}, coluna ${COUNT.format(span.column)}`
  const end = `linha ${COUNT.format(span.endLine)}, coluna ${COUNT.format(span.endColumn)}`
  return `Da ${start} à ${end} · ${COUNT.format(span.end - span.start)} caracteres`
}

function CutNotice({ where }: { where: 'antes' | 'depois' }) {
  return <p className="text-xs text-warning">… parte da instrução {where} deste trecho não é mostrada.</p>
}
