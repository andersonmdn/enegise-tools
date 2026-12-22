import { useId, useRef, useState, type KeyboardEvent } from 'react'
import { Lock, Plus, RotateCcw, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  decodeConditional,
  decodeInteger,
  decodeSwitch,
  decodeText,
  encodeConditional,
  encodeInteger,
  encodeRaw,
  encodeSwitch,
  encodeText,
  type CodecResult,
} from '../edit/codecs'
import type { CatalogEntry, FieldModel } from '../edit/properties'
import type { CommitResult } from '../use-editor'

/**
 * Campos editáveis do painel. Cada campo guarda um rascunho local e só grava ao confirmar
 * (Enter, saída do campo ou o botão do indicador); Esc volta ao valor atual. Um valor recusado
 * fica no campo com a explicação e não entra no documento.
 *
 * Quando o valor no documento muda (gravação, Desfazer, Refazer), o rascunho volta a ele; o campo
 * não é recriado, e o foco continua onde estava.
 */

interface FieldProps {
  field: FieldModel
  /** Valor no arquivo importado; `null` quando igual ao atual não importa. */
  originalRaw: string | null
  /** Atributo incluído nesta sessão (não existia no arquivo). */
  added?: boolean
  onRemoveAdded?: () => void
  /** Quebra de linha do documento, para o valor bruto; `null` sem quebra única. */
  newline: string | null
  onCommit: (field: FieldModel, raw: string) => CommitResult
  onRevert: (field: FieldModel, raw: string) => void
  /** Duas colunas por linha, como X/Y e Largura/Altura no protótipo. */
  compact?: boolean
  /** A dica já aparece uma vez na seção. */
  hideHint?: boolean
}

const LABEL = 'w-28 shrink-0 pt-1.5 text-xs text-ink-faint break-words'
const INPUT =
  'focus-ring h-7 w-full min-w-0 rounded border border-line bg-surface px-1.5 text-[13px] text-ink tabular-nums aria-[invalid=true]:border-danger coarse:h-10'

export function PropertyField(props: FieldProps) {
  const { field, originalRaw, compact } = props
  const changed = originalRaw !== null && originalRaw !== field.raw
  const editor = field.editor
  return (
    <div className={compact ? 'py-1' : 'px-3 py-1'} data-property={field.name}>
      <div className="flex items-start gap-2">
        <span className={compact ? 'w-14 shrink-0 break-words pt-1.5 text-xs text-ink-faint' : LABEL} title={field.name}>
          {field.label}
          {changed && (
            <span className="ml-1 inline-block size-1.5 rounded-full bg-warning align-middle" title="Alterado" aria-label="(alterado)" />
          )}
          {props.added && (
            <span className="ml-1 rounded bg-success/15 px-1 text-[10px] font-medium text-success" title="Incluído nesta sessão">
              incluído
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          {editor.kind === 'readonly' ? (
            <ReadOnlyValue field={field} reason={editor.reason} />
          ) : editor.kind === 'switch' ? (
            <SwitchEditor {...props} />
          ) : editor.kind === 'conditional' ? (
            <ConditionalEditor {...props} />
          ) : (
            <TextEditor {...props} />
          )}
          {props.added && props.onRemoveAdded && (
            <button
              type="button"
              onClick={props.onRemoveAdded}
              className="focus-ring mt-0.5 inline-flex items-center gap-1 rounded text-[11px] text-ink-faint hover:text-ink"
              aria-label={`${field.label}: retirar atributo incluído`}
            >
              <X aria-hidden className="size-3" />
              Retirar
            </button>
          )}
          {changed && editor.kind !== 'readonly' && (
            <button
              type="button"
              onClick={() => props.onRevert(field, originalRaw)}
              className="focus-ring mt-0.5 inline-flex items-center gap-1 rounded text-[11px] text-ink-faint hover:text-ink"
              title={`Valor original: ${originalRaw}`}
              aria-label={`${field.label}: voltar ao original`}
            >
              <RotateCcw aria-hidden className="size-3" />
              {compact ? 'original' : 'Voltar ao original'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function ReadOnlyValue({ field, reason }: { field: FieldModel; reason: string }) {
  return (
    <div className="min-w-0 pt-1">
      <span className="code-text block max-h-24 overflow-auto whitespace-pre-wrap break-all text-xs text-ink-muted">{field.raw}</span>
      <span className="mt-0.5 flex items-start gap-1 text-[11px] text-ink-faint">
        <Lock aria-hidden className="mt-0.5 size-3 shrink-0" />
        {reason}
      </span>
    </div>
  )
}

/** Como o campo mostra o valor e como devolve o `raw`. */
function codecFor(field: FieldModel, newline: string | null): { initial: string; encode: (value: string) => CodecResult } {
  switch (field.editor.kind) {
    case 'integer':
      return { initial: decodeInteger(field.raw), encode: (value) => encodeInteger(value, field.raw) }
    case 'text':
    case 'longtext':
    case 'expression':
      return { initial: decodeText(field.raw).replace(/\r\n?/g, '\n'), encode: (value) => encodeText(value, field.raw) }
    default:
      return { initial: field.raw, encode: (value) => encodeRaw(value, newline) }
  }
}

function TextEditor({ field, newline, onCommit, hideHint }: FieldProps) {
  const { initial, encode } = codecFor(field, newline)
  const [draft, setDraft] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [seen, setSeen] = useState(field.raw)
  if (seen !== field.raw) {
    setSeen(field.raw)
    setDraft(initial)
    setError(null)
  }
  const errorId = useId()
  const kind = field.editor.kind
  const multiline = kind === 'longtext' || kind === 'expression' || (kind === 'raw' && (initial.length > 40 || /[\r\n]/.test(initial)))

  /** Usa o valor do próprio campo: a confirmação pode chegar antes da renderização com o último rascunho. */
  function commit(value: string) {
    if (value === initial) {
      setError(null)
      return
    }
    const encoded = encode(value)
    const result: CommitResult = encoded.ok ? onCommit(field, encoded.raw) : { ok: false, error: encoded.error }
    setError(result.ok ? null : result.error)
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      setDraft(initial)
      setError(null)
      return
    }
    // Em campos de várias linhas, Enter quebra a linha; Ctrl+Enter confirma.
    if (event.key === 'Enter' && (!multiline || event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      commit(event.currentTarget.value)
    }
    if (kind === 'integer' && (event.key === 'ArrowUp' || event.key === 'ArrowDown') && /^-?\d+$/.test(draft.trim())) {
      event.preventDefault()
      const next = String(Number.parseInt(draft, 10) + (event.key === 'ArrowUp' ? 1 : -1))
      setDraft(next)
      const encoded = encode(next)
      if (encoded.ok) setError(onCommit(field, encoded.raw).ok ? null : 'valor recusado')
    }
  }

  const common = {
    'aria-label': field.label,
    'aria-invalid': error !== null,
    'aria-describedby': error ? errorId : undefined,
    value: draft,
    spellCheck: false,
    onChange: (event: { target: { value: string } }) => setDraft(event.target.value),
    onBlur: (event: { currentTarget: { value: string } }) => commit(event.currentTarget.value),
    onKeyDown,
  }

  return (
    <>
      {multiline ? (
        <textarea
          {...common}
          rows={kind === 'expression' || kind === 'raw' ? 3 : 2}
          className={cn(INPUT, 'h-auto resize-y py-1 leading-5', (kind === 'expression' || kind === 'raw') && 'font-mono text-xs')}
        />
      ) : (
        <input
          {...common}
          inputMode={kind === 'integer' ? 'numeric' : undefined}
          className={cn(INPUT, kind === 'raw' && 'font-mono text-xs')}
        />
      )}
      {kind === 'raw' && <span className="block text-[11px] text-ink-faint">Valor bruto, como fica no arquivo{field.hint ? ` · ${field.hint}` : ''}</span>}
      {kind !== 'raw' && field.hint && !hideHint && <span className="block text-[11px] text-ink-faint">{field.hint}</span>}
      {multiline && <span className="block text-[11px] text-ink-faint">Ctrl+Enter ou sair do campo confirma</span>}
      {error && (
        <span id={errorId} role="alert" className="block text-[11px] text-danger">
          {error}
        </span>
      )}
    </>
  )
}

function SwitchEditor({ field, onCommit, hideHint }: FieldProps) {
  const on = decodeSwitch(field.raw)
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-wrap items-center gap-2 pt-0.5">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={field.label}
        onClick={() => {
          const encoded = encodeSwitch(!on, field.raw)
          const result = encoded.ok ? onCommit(field, encoded.raw) : { ok: false as const, error: encoded.error }
          setError(result.ok ? null : result.error)
        }}
        className={cn(
          'focus-ring relative h-5 w-9 shrink-0 rounded-full border transition-colors',
          on ? 'border-accent bg-accent' : 'border-line-strong bg-line',
        )}
      >
        <span className={cn('absolute top-0.5 size-3.5 rounded-full bg-white shadow transition-[left]', on ? 'left-[18px]' : 'left-0.5')} />
      </button>
      <span className="text-[13px] text-ink">{on ? 'Sim' : 'Não'}</span>
      <span className="code-text text-[11px] text-ink-faint">{field.raw}</span>
      {field.hint && !hideHint && <span className="block w-full text-[11px] text-ink-faint">{field.hint}</span>}
      {error && (
        <span role="alert" className="block w-full text-[11px] text-danger">
          {error}
        </span>
      )}
    </div>
  )
}

function ConditionalEditor({ field, onCommit }: FieldProps) {
  const parts = decodeConditional(field.raw)!
  const normalize = (text: string) => text.replace(/\r\n?/g, '\n')
  const [defaultValue, setDefaultValue] = useState(normalize(parts.defaultValue))
  const [expression, setExpression] = useState(normalize(parts.expression))
  const [error, setError] = useState<string | null>(null)
  const [seen, setSeen] = useState(field.raw)
  if (seen !== field.raw) {
    setSeen(field.raw)
    setDefaultValue(normalize(parts.defaultValue))
    setExpression(normalize(parts.expression))
    setError(null)
  }

  const defaultRef = useRef<HTMLInputElement>(null)
  const expressionRef = useRef<HTMLTextAreaElement>(null)

  /** Lê os dois campos: a confirmação pode chegar antes da renderização com o último rascunho. */
  function commit() {
    const next = { defaultValue: defaultRef.current?.value ?? defaultValue, expression: expressionRef.current?.value ?? expression }
    if (next.defaultValue === normalize(parts.defaultValue) && next.expression === normalize(parts.expression)) return
    const encoded = encodeConditional(next, field.raw)
    const result = encoded.ok ? onCommit(field, encoded.raw) : { ok: false as const, error: encoded.error }
    setError(result.ok ? null : result.error)
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      commit()
    }
  }

  return (
    <div className="space-y-1">
      <input
        ref={defaultRef}
        aria-label={`${field.label}: valor padrão`}
        value={defaultValue}
        spellCheck={false}
        onChange={(event) => setDefaultValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit()
          }
        }}
        className={INPUT}
      />
      <textarea
        ref={expressionRef}
        aria-label={`${field.label}: expressão`}
        value={expression}
        rows={2}
        spellCheck={false}
        onChange={(event) => setExpression(event.target.value)}
        onBlur={commit}
        onKeyDown={onKeyDown}
        className={cn(INPUT, 'h-auto resize-y py-1 font-mono text-xs leading-5')}
      />
      <span className="block text-[11px] text-ink-faint">Valor padrão e expressão do PowerBuilder, editados como texto; nada é avaliado</span>
      {error && (
        <span role="alert" className="block text-[11px] text-danger">
          {error}
        </span>
      )}
    </div>
  )
}

/**
 * Atributo do catálogo ausente no controle. Nada é gravado até o usuário escolher um valor:
 * nenhum valor padrão é presumido.
 */
export function AbsentField({ entry, onInsert }: { entry: CatalogEntry; onInsert: (name: string, raw: string) => CommitResult }) {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const errorId = useId()

  function insert(encoded: CodecResult) {
    const result: CommitResult = encoded.ok ? onInsert(entry.name, encoded.raw) : { ok: false, error: encoded.error }
    setError(result.ok ? null : result.error)
    if (result.ok) setDraft('')
  }

  function confirm(value: string) {
    if (value.trim() === '') return
    insert(entry.editor === 'integer' ? encodeInteger(value, '""') : encodeText(value, '""'))
  }

  return (
    <div className="px-3 py-1" data-absent-property={entry.name}>
      <div className="flex items-start gap-2">
        <span className={LABEL} title={entry.name}>
          {entry.label}
        </span>
        <div className="min-w-0 flex-1">
          {entry.editor === 'switch' ? (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {(['1', '0'] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => insert(encodeSwitch(value === '1', '""'))}
                  className="focus-ring inline-flex h-6 items-center gap-1 rounded border border-dashed border-line-strong px-1.5 text-[11px] text-ink-muted hover:border-accent hover:text-ink coarse:h-10"
                  aria-label={`Incluir ${entry.label} = ${value === '1' ? 'Sim' : 'Não'}`}
                >
                  <Plus aria-hidden className="size-3" />
                  {value === '1' ? 'Sim' : 'Não'}
                </button>
              ))}
            </div>
          ) : (
            <input
              aria-label={`Incluir ${entry.label}`}
              aria-invalid={error !== null}
              aria-describedby={error ? errorId : undefined}
              value={draft}
              placeholder="ausente no SRD"
              spellCheck={false}
              inputMode={entry.editor === 'integer' ? 'numeric' : undefined}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={(event) => confirm(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  confirm(event.currentTarget.value)
                }
                if (event.key === 'Escape') {
                  event.stopPropagation()
                  setDraft('')
                  setError(null)
                }
              }}
              className={cn(INPUT, 'border-dashed placeholder:text-ink-faint')}
            />
          )}
          <span className="block text-[11px] text-ink-faint">
            <code className="code-text">{entry.name}</code>
            {entry.hint ? ` · ${entry.hint}` : ''}
          </span>
          {entry.restriction && <span className="block text-[11px] text-warning">{entry.restriction}</span>}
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
