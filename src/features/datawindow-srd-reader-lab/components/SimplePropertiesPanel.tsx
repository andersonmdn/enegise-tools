import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Database, Info, Lock, SlidersHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'
import { decodeInteger, decodeSwitch, encodeInteger, encodeSwitch, isIntegerRaw, type CodecResult } from '../edit/codecs'
import { fieldsOf, supportOf, type FieldModel } from '../edit/properties'
import { fieldTypeLabel, type DataField } from '../model/fields'
import { elementTitle, kindLabel } from '../model/labels'
import type { LabElement } from '../model/types'
import { textAttr } from '../model/values'
import { resolveColorNumber, rgbToCss } from '../rendering/colors'
import { ALIGN_LABEL, BORDER_LABEL, fontFace, isFontAvailable } from '../rendering/typography'
import type { CommitResult } from '../use-editor'
import { PropertyField } from './PropertyFields'

/**
 * Propriedades no modo **Simples (PO)**: um subconjunto do catálogo experimental com nomes em
 * linguagem comum, agrupado em Conteúdo, Aparência e Layout. Não é outro modelo: cada linha é um
 * `FieldModel` de `fieldsOf` (o mesmo do modo Avançado), gravado pelo mesmo `onCommit`, com os
 * mesmos codecs, o mesmo histórico (Desfazer/Refazer) e a mesma exportação.
 *
 * Só entram editores seguros: valor com a forma esperada pelo catálogo. Valor por condição,
 * valor bruto ou atributo protegido aparece como "ver no modo Avançado", nunca editável aqui.
 * Enumerações (alinhamento, borda) usam só os códigos que a camada de desenho já interpreta
 * (`rendering/typography.ts`); outro código fica somente leitura. Cores usam a fórmula RGB
 * documentada do PowerBuilder (`rendering/colors.ts`). SQL, definição de campos, expressões,
 * nome e `id` nunca aparecem como editáveis.
 */

type SimpleKind = 'text' | 'number' | 'switch' | 'bold' | 'fontSize' | 'align' | 'border' | 'color'

interface SimpleSpec {
  readonly name: string
  readonly label: string
  readonly kind: SimpleKind
  readonly hint?: string
}

type SectionId = 'content' | 'appearance' | 'layout'

const SECTION_LABELS: Record<SectionId, string> = { content: 'Conteúdo', appearance: 'Aparência', layout: 'Layout' }

/** Códigos de alinhamento lidos pelo desenho (`horizontalAlign`). */
const ALIGN_OPTIONS = [
  { code: 0, label: ALIGN_LABEL.left },
  { code: 1, label: ALIGN_LABEL.right },
  { code: 2, label: ALIGN_LABEL.center },
  { code: 3, label: ALIGN_LABEL.justify },
]

/** Códigos de borda lidos pelo desenho (`borderKind`), na mesma ordem. */
const BORDER_OPTIONS = (['none', 'shadowbox', 'box', 'resize', 'underline', 'lowered', 'raised'] as const).map((kind, code) => ({
  code,
  label: BORDER_LABEL[kind],
}))

function contentSpecs(control: string | null): SimpleSpec[] {
  const textLabel = control === 'groupbox' ? 'Título' : control === 'button' ? 'Texto do botão' : 'Texto exibido'
  return [
    { name: 'text', label: textLabel, kind: 'text' },
    { name: 'format', label: 'Formato de exibição', kind: 'text', hint: 'Máscara do PowerBuilder, gravada como está; não é aplicada no desenho' },
  ]
}

const APPEARANCE: readonly SimpleSpec[] = [
  { name: 'font.face', label: 'Fonte', kind: 'text' },
  { name: 'font.height', label: 'Tamanho do texto', kind: 'fontSize' },
  { name: 'font.weight', label: 'Negrito', kind: 'bold' },
  { name: 'font.italic', label: 'Itálico', kind: 'switch' },
  { name: 'font.underline', label: 'Sublinhado', kind: 'switch' },
  { name: 'alignment', label: 'Alinhamento', kind: 'align' },
  { name: 'color', label: 'Cor do texto', kind: 'color' },
  { name: 'background.color', label: 'Cor de fundo', kind: 'color' },
  { name: 'border', label: 'Borda', kind: 'border' },
  { name: 'pen.color', label: 'Cor da linha', kind: 'color' },
  { name: 'pen.width', label: 'Espessura da linha', kind: 'number' },
  { name: 'brush.color', label: 'Cor do preenchimento', kind: 'color' },
  { name: 'visible', label: 'Mostrar elemento', kind: 'switch', hint: 'Desligado: o elemento fica oculto quando a tela é executada' },
]

const BOX_LAYOUT: readonly SimpleSpec[] = [
  { name: 'width', label: 'Largura', kind: 'number' },
  { name: 'height', label: 'Altura', kind: 'number' },
  { name: 'x', label: 'Posição horizontal', kind: 'number' },
  { name: 'y', label: 'Posição vertical', kind: 'number' },
]

const LINE_LAYOUT: readonly SimpleSpec[] = [
  { name: 'x1', label: 'Início horizontal', kind: 'number' },
  { name: 'y1', label: 'Início vertical', kind: 'number' },
  { name: 'x2', label: 'Fim horizontal', kind: 'number' },
  { name: 'y2', label: 'Fim vertical', kind: 'number' },
]

const BAND_LAYOUT: readonly SimpleSpec[] = [{ name: 'height', label: 'Altura da banda', kind: 'number' }]
const BAND_APPEARANCE: readonly SimpleSpec[] = [{ name: 'color', label: 'Cor da banda', kind: 'color' }]

/** Propriedades do modo Simples para o elemento, por seção (só as que existem no SRD). */
function simpleSpecsOf(element: LabElement): Record<SectionId, readonly SimpleSpec[]> {
  if (element.category === 'band') return { content: [], appearance: BAND_APPEARANCE, layout: BAND_LAYOUT }
  if (element.category !== 'control') return { content: [], appearance: [], layout: [] }
  return {
    content: contentSpecs(element.control),
    appearance: APPEARANCE,
    layout: element.control === 'line' ? LINE_LAYOUT : BOX_LAYOUT,
  }
}

interface SimplePropertiesPanelProps {
  element: LabElement | null
  /** Column: campo de `table(...)` que ela representa. */
  field: DataField | null
  unitLabel: string
  /** Valor do atributo no arquivo importado; `null` se não existia. */
  originalRaw: (attrIndex: number) => string | null
  newline: string | null
  /** O mesmo caminho de gravação do modo Avançado. */
  onCommit: (field: FieldModel, raw: string) => CommitResult
  onAdvanced: () => void
}

export function SimplePropertiesPanel({ element, field, unitLabel, originalRaw, newline, onCommit, onAdvanced }: SimplePropertiesPanelProps) {
  if (!element) {
    return <p className="p-4 text-ink-muted">Selecione um elemento no desenho ou em Bandas e controles.</p>
  }
  const support = supportOf(element)
  const byName = new Map(fieldsOf(element).map((item) => [item.name.toLowerCase(), item]))
  const specs = simpleSpecsOf(element)
  const sections = (Object.keys(SECTION_LABELS) as SectionId[])
    .map((id) => ({ id, rows: specs[id].filter((spec) => byName.has(spec.name)) }))
    .filter((section) => section.rows.length > 0)

  return (
    <div className="pb-4" data-testid="simple-properties">
      <div className="border-b px-4 py-2.5">
        <p className="text-xs text-ink-faint">{element.category === 'band' ? 'Banda' : kindLabel(element)}</p>
        <h3 className="break-words font-medium text-ink">{elementTitle(element)}</h3>
      </div>

      {element.control === 'column' && <FieldInfo element={element} field={field} />}
      {element.control === 'compute' && (
        <Note>Campo calculado: a fórmula não é executada aqui. Para ver ou editar a fórmula, use o modo Avançado.</Note>
      )}

      {sections.length === 0 ? (
        <Note>
          {support.editable
            ? 'Este elemento não tem propriedades simples para ajustar.'
            : `Este elemento não é editável: ${support.reason ?? 'sem edição'}.`}{' '}
          Os detalhes técnicos ficam no modo Avançado.
        </Note>
      ) : (
        sections.map((section) => (
          <section key={section.id} aria-label={SECTION_LABELS[section.id]} className="border-b py-1.5">
            <h4 className="px-3 pb-0.5 text-xs font-medium text-ink-muted">{SECTION_LABELS[section.id]}</h4>
            {section.rows.map((spec) => (
              <SimpleRow
                key={`${element.id}:${spec.name}`}
                spec={spec.name === 'font.face' ? { ...spec, hint: fontNote(element) ?? undefined } : spec}
                field={byName.get(spec.name)!}
                originalRaw={originalRaw(byName.get(spec.name)!.attrIndex)}
                newline={newline}
                onCommit={onCommit}
                onAdvanced={onAdvanced}
              />
            ))}
            {section.id === 'layout' && <p className="px-3 pt-0.5 text-[11px] text-ink-faint">Medidas na unidade do DataWindow: {unitLabel}</p>}
          </section>
        ))
      )}

      <div className="px-4 pt-3">
        <button type="button" onClick={onAdvanced} className="focus-ring inline-flex items-center gap-1.5 rounded text-xs text-accent-ink underline">
          <SlidersHorizontal aria-hidden className="size-3.5" />
          Ver todas as propriedades (modo Avançado)
        </button>
      </div>
    </div>
  )
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="m-3 flex gap-2 rounded-md border border-accent/30 bg-accent/5 p-2 text-xs text-ink">
      <Info aria-hidden className="mt-0.5 size-3.5 shrink-0 text-accent" />
      <span>{children}</span>
    </p>
  )
}

/** Informações do campo de dados da Column: leitura apenas; a fonte de dados nunca muda aqui. */
function FieldInfo({ element, field }: { element: LabElement; field: DataField | null }) {
  const format = textAttr(element.attrs, 'format')
  const typeLabel = fieldTypeLabel(field?.type ?? null)
  return (
    <section aria-label="Informações do campo" className="border-b px-3 py-2 text-sm">
      <h4 className="flex items-center gap-1.5 pb-1 text-xs font-medium text-ink-muted">
        <Database aria-hidden className="size-3.5" />
        Informações do campo
      </h4>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[13px]">
        <dt className="text-ink-faint">Campo de dados</dt>
        <dd className="break-words text-ink">{field?.name ?? 'não encontrado na fonte de dados'}</dd>
        <dt className="text-ink-faint">Tipo</dt>
        <dd className="text-ink">{typeLabel ?? 'não informado'}</dd>
        <dt className="text-ink-faint">Formato</dt>
        <dd className="break-words text-ink">{format ?? 'padrão'}</dd>
        {field && field.usages.length > 1 && (
          <>
            <dt className="text-ink-faint">No layout</dt>
            <dd className="text-ink">{field.usages.length} elementos mostram este campo</dd>
          </>
        )}
      </dl>
      <p className="mt-1 text-[11px] text-ink-faint">
        {field ? 'Vinculado à fonte de dados. ' : ''}Aqui só muda a aparência do campo; a consulta e a definição dos campos não são alteradas.
      </p>
    </section>
  )
}

interface RowProps {
  spec: SimpleSpec
  field: FieldModel
  originalRaw: string | null
  newline: string | null
  onCommit: (field: FieldModel, raw: string) => CommitResult
  onAdvanced: () => void
}

/** Uma propriedade simples: o editor seguro para o valor, ou o motivo de ficar no modo Avançado. */
function SimpleRow({ spec, field, originalRaw, newline, onCommit, onAdvanced }: RowProps) {
  // Mesmo campo do catálogo, com o nome em linguagem comum (aparece também no histórico).
  const friendly: FieldModel = { ...field, label: spec.label, hint: spec.hint ?? null }
  const blocked = blockedReason(spec, field)
  if (blocked) return <Blocked label={spec.label} reason={blocked} onAdvanced={onAdvanced} />
  if (spec.kind === 'text' || spec.kind === 'number') {
    return (
      <PropertyField
        field={friendly}
        originalRaw={originalRaw}
        newline={newline}
        onCommit={onCommit}
        onRevert={onCommit}
      />
    )
  }
  const changed = originalRaw !== null && originalRaw !== field.raw
  return (
    <Line label={spec.label} changed={changed} hint={spec.hint}>
      <Editor spec={spec} field={friendly} onCommit={onCommit} />
    </Line>
  )
}

/** Por que a propriedade não é editável no modo Simples; `null` quando é. */
function blockedReason(spec: SimpleSpec, field: FieldModel): string | null {
  const kind = field.editor.kind
  if (field.editor.kind === 'readonly') return field.editor.reason
  if (kind === 'conditional') return 'depende de uma condição'
  if (kind === 'raw' || kind === 'expression') return 'valor em formato especial'
  if (spec.kind === 'text') return kind === 'text' || kind === 'longtext' ? null : 'valor em formato especial'
  if (spec.kind === 'switch') return kind === 'switch' ? null : 'valor em formato especial'
  // Demais: número inteiro literal.
  if (kind !== 'integer' || !isIntegerRaw(field.raw)) return 'valor em formato especial'
  const value = Number.parseInt(decodeInteger(field.raw), 10)
  if (spec.kind === 'align' && !ALIGN_OPTIONS.some((option) => option.code === value)) return `código ${value} sem tradução conhecida`
  if (spec.kind === 'border' && !BORDER_OPTIONS.some((option) => option.code === value)) return `código ${value} sem tradução conhecida`
  if (spec.kind === 'color' && (value < 0 || value > 0x7fffffff)) return 'número fora da faixa de cores'
  if (spec.kind === 'fontSize' && value === 0) return 'tamanho não informado'
  return null
}

function Blocked({ label, reason, onAdvanced }: { label: string; reason: string; onAdvanced: () => void }) {
  return (
    <Line label={label}>
      <span className="flex items-start gap-1 pt-1 text-[12px] text-ink-muted">
        <Lock aria-hidden className="mt-0.5 size-3 shrink-0" />
        <span>
          {reason.charAt(0).toUpperCase() + reason.slice(1)}.{' '}
          <button type="button" onClick={onAdvanced} className="focus-ring rounded text-accent-ink underline">
            Ver no modo Avançado
          </button>
        </span>
      </span>
    </Line>
  )
}

function Line({ label, changed, hint, children }: { label: string; changed?: boolean; hint?: string; children: ReactNode }) {
  return (
    <div className="px-3 py-1">
      <div className="flex items-start gap-2">
        <span className="w-28 shrink-0 break-words pt-1.5 text-xs text-ink-faint">
          {label}
          {changed && <span className="ml-1 inline-block size-1.5 rounded-full bg-warning align-middle" title="Alterado" aria-label="(alterado)" />}
        </span>
        <div className="min-w-0 flex-1">
          {children}
          {hint && <span className="block text-[11px] text-ink-faint">{hint}</span>}
        </div>
      </div>
    </div>
  )
}

const SELECT =
  'focus-ring h-7 w-full min-w-0 rounded border border-line bg-surface px-1 text-[13px] text-ink aria-[invalid=true]:border-danger coarse:h-10'

function Editor({ spec, field, onCommit }: { spec: SimpleSpec; field: FieldModel; onCommit: (field: FieldModel, raw: string) => CommitResult }) {
  const [error, setError] = useState<string | null>(null)
  const errorId = useId()
  const save = (encoded: CodecResult) => {
    const result: CommitResult = encoded.ok ? onCommit(field, encoded.raw) : { ok: false, error: encoded.error }
    setError(result.ok ? null : result.error)
  }
  const value = spec.kind === 'switch' ? 0 : Number.parseInt(decodeInteger(field.raw), 10)
  const alert = error && (
    <span id={errorId} role="alert" className="block text-[11px] text-danger">
      {error}
    </span>
  )

  switch (spec.kind) {
    case 'switch':
    case 'bold': {
      const on = spec.kind === 'switch' ? decodeSwitch(field.raw) : value >= 600
      return (
        <>
          <label className="flex items-center gap-2 pt-1 text-[13px] text-ink">
            <input
              type="checkbox"
              checked={on}
              aria-label={spec.label}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) =>
                save(spec.kind === 'switch' ? encodeSwitch(event.target.checked, field.raw) : encodeInteger(event.target.checked ? '700' : '400', field.raw))
              }
              className="focus-ring size-4 accent-[rgb(var(--accent))]"
            />
            <span aria-hidden>{on ? 'Sim' : 'Não'}</span>
          </label>
          {alert}
        </>
      )
    }
    case 'align':
    case 'border': {
      const options = spec.kind === 'align' ? ALIGN_OPTIONS : BORDER_OPTIONS
      return (
        <>
          <select
            aria-label={spec.label}
            value={value}
            onChange={(event) => save(encodeInteger(event.target.value, field.raw))}
            className={SELECT}
          >
            {options.map((option) => (
              <option key={option.code} value={option.code}>
                {option.label.charAt(0).toUpperCase() + option.label.slice(1)}
              </option>
            ))}
          </select>
          {alert}
        </>
      )
    }
    case 'fontSize':
      return <FontSizeEditor field={field} value={value} onSave={save} error={alert} />
    case 'color':
      return <ColorEditor field={field} value={value} onSave={save} error={alert} />
    default:
      return null
  }
}

/**
 * `font.height` negativo é o tamanho em pontos (como o PowerBuilder exporta); positivo, a unidade
 * do DataWindow. O campo mostra pontos e grava o negativo; o positivo é mostrado e gravado como está.
 */
function FontSizeEditor({ field, value, onSave, error }: { field: FieldModel; value: number; onSave: (encoded: CodecResult) => void; error: ReactNode }) {
  const points = value < 0
  const shown = String(points ? -value : value)
  const [draft, setDraft] = useState(shown)
  const [seen, setSeen] = useState(field.raw)
  if (seen !== field.raw) {
    setSeen(field.raw)
    setDraft(shown)
  }
  function commit(text: string) {
    const trimmed = text.trim()
    if (trimmed === shown) return
    if (!/^\d+$/.test(trimmed) || Number.parseInt(trimmed, 10) < 1) {
      onSave({ ok: false, error: 'informe um tamanho inteiro maior que zero' })
      return
    }
    onSave(encodeInteger(points ? `-${trimmed}` : trimmed, field.raw))
  }
  return (
    <>
      <span className="flex items-center gap-1.5">
        <input
          aria-label={`${field.label}${points ? ' (pontos)' : ''}`}
          inputMode="numeric"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={(event) => commit(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              commit(event.currentTarget.value)
            }
            if (event.key === 'Escape') {
              event.stopPropagation()
              setDraft(shown)
            }
          }}
          className="focus-ring h-7 w-20 rounded border border-line bg-surface px-1.5 text-[13px] tabular-nums text-ink coarse:h-10"
        />
        <span className="text-xs text-ink-muted">{points ? 'pt' : 'unidades do DataWindow'}</span>
      </span>
      {error}
    </>
  )
}

/**
 * Cor RGB pela fórmula documentada do PowerBuilder (vermelho no byte baixo). Cor do sistema ou
 * transparência aparece pelo nome; escolher uma cor grava o número RGB. Grava ao confirmar a
 * escolha (evento `change`), uma entrada por escolha no histórico.
 */
function ColorEditor({ field, value, onSave, error }: { field: FieldModel; value: number; onSave: (encoded: CodecResult) => void; error: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null)
  const rgb = value >= 0 && value <= 0xffffff
  const resolved = resolveColorNumber(value)
  // Cor do sistema começa no tom desenhado; transparente, no branco. Qualquer outra escolha grava.
  const css = rgb ? rgbToCss(value) : (resolved.css ?? '#ffffff')
  // O `change` nativo (e não o `onChange` do React, que dispara a cada movimento do seletor) grava
  // uma vez por escolha confirmada; o ouvinte é refeito quando o valor ou `onSave` mudam.
  useEffect(() => {
    const input = ref.current
    if (!input) return
    const onChange = () => {
      const hex = input.value
      if (!/^#[0-9a-f]{6}$/i.test(hex) || hex.toLowerCase() === css.toLowerCase()) return
      const red = Number.parseInt(hex.slice(1, 3), 16)
      const green = Number.parseInt(hex.slice(3, 5), 16)
      const blue = Number.parseInt(hex.slice(5, 7), 16)
      onSave(encodeInteger(String(red + green * 256 + blue * 65536), field.raw))
    }
    input.addEventListener('change', onChange)
    return () => input.removeEventListener('change', onChange)
  }, [css, field.raw, onSave])
  return (
    <>
      <span className="flex flex-wrap items-center gap-2">
        <input
          ref={ref}
          type="color"
          aria-label={field.label}
          defaultValue={css}
          key={field.raw}
          className={cn('focus-ring h-7 w-10 cursor-pointer rounded border border-line bg-surface p-0.5 coarse:h-10')}
        />
        <span data-testid="color-name" className="text-xs text-ink-muted">
          {rgb ? css.toUpperCase() : `${resolved.label ?? 'Cor especial'} (escolher grava uma cor fixa)`}
        </span>
      </span>
      {error}
    </>
  )
}

/** Fonte instalada? Mostrado como dica junto do nome, sem alterar nada. */
function fontNote(element: LabElement): string | null {
  const face = fontFace(element)
  if (!face.original) return null
  return isFontAvailable(face.original) === false ? `Não instalada neste computador; exibida com ${face.substitute}` : null
}
