import { AlertTriangle, ChevronRight, Info, OctagonX } from 'lucide-react'
import { absentFieldsOf, fieldsOf, GROUP_LABELS, GROUP_ORDER, supportOf, type FieldModel } from '../edit/properties'
import { REFERENCE_LABELS, type OutgoingScan, type ReferenceScan } from '../edit/references'
import type { DataField } from '../model/fields'
import { CATEGORY_LABELS, elementTitle, kindLabel, READING_LABELS, usedAttributes } from '../model/labels'
import type { LabAttr, LabDiagnostic, LabElement, SourceSpan } from '../model/types'
import { findAttr, hasHexMarker, integerAttr, splitExpression } from '../model/values'
import type { CommitResult } from '../use-editor'
import { AbsentField, PropertyField } from './PropertyFields'

interface PropertiesPanelProps {
  element: LabElement | null
  elementsById: ReadonlyMap<string, LabElement>
  /** Diagnósticos ligados a este elemento. */
  diagnostics: readonly LabDiagnostic[]
  onSelect: (id: string) => void
  /** Mostra o atributo (posição em `attrs`) na origem. */
  onFocusAttr: (index: number) => void
  /** Valor do atributo no arquivo importado; `null` se não existia. */
  originalRaw: (attrIndex: number) => string | null
  /** Elemento acrescentado nesta sessão (duplicado ou criado): nenhum atributo dele é "incluído". */
  isNew: boolean
  newline: string | null
  /** Unidade nativa do DataWindow: os valores de posição e tamanho são mostrados e gravados nela. */
  unitLabel: string
  onCommit: (field: FieldModel, raw: string) => CommitResult
  /** Inclui um atributo ausente do catálogo, com o valor no formato do SRD. */
  onInsert: (name: string, raw: string) => CommitResult
  /** Retira um atributo incluído nesta sessão. */
  onRemoveAdded: (name: string) => void
  /** Onde o nome do elemento é citado; `null` quando ele não tem nome. */
  references: ReferenceScan | null
  /** Column: campo de `table(...)` que ela representa. */
  field: DataField | null
  /** Elemento novo: atributos copiados do modelo que merecem revisão. */
  inherited: readonly string[]
  /** O que as expressões do elemento citam (etapa 7); `null` fora de controles. */
  outgoing?: OutgoingScan | null
  /** Criado nesta sessão a partir de modelo sintético do laboratório. */
  synthetic?: boolean
}

/** Conteúdo bruto muito longo, como `data(...)`, é cortado na tela; o arquivo não é alterado. */
const RAW_LIMIT = 4000
const COUNT = new Intl.NumberFormat('pt-BR')

/**
 * Inspeção e edição do elemento selecionado. Os campos vêm do catálogo experimental
 * (`edit/properties.ts`): cada atributo existente aparece com o editor adequado, ou somente
 * leitura com o motivo. Nenhum valor é completado ou presumido.
 */
export function PropertiesPanel({
  element,
  elementsById,
  diagnostics,
  onSelect,
  onFocusAttr,
  originalRaw,
  isNew,
  newline,
  unitLabel,
  onCommit,
  onInsert,
  onRemoveAdded,
  references,
  field,
  inherited,
  outgoing = null,
  synthetic = false,
}: PropertiesPanelProps) {
  if (!element) {
    return <p className="p-4 text-ink-muted">Selecione um elemento na estrutura ou na visualização.</p>
  }

  const tableColumn = element.tableColumnId ? elementsById.get(element.tableColumnId) : undefined
  const hasGeometry = element.category === 'control' || element.category === 'unrepresented'
  const support = supportOf(element)
  const fields = fieldsOf(element)
  const absent = absentFieldsOf(element)

  return (
    <div className="pb-4">
      <div className="border-b px-4 py-2.5">
        <p className="text-xs text-ink-faint">{CATEGORY_LABELS[element.category]}</p>
        <h3 className="break-words font-medium text-ink">{elementTitle(element)}</h3>
        {!support.editable && (
          <p role="note" className="mt-1 text-xs text-ink-muted">
            Somente leitura: {support.reason}.
          </p>
        )}
        {isNew && (
          <p className="mt-1 text-xs text-success">
            {synthetic
              ? 'Acrescentado nesta sessão a partir do modelo sintético do laboratório: atributos mínimos com valores neutros, identidade e nome próprios.'
              : 'Acrescentado nesta sessão: identidade e nome próprios, atributos copiados do modelo.'}
          </p>
        )}
        {isNew && inherited.length > 0 && (
          <p role="note" className="mt-1 text-xs text-warning">
            Herdados do modelo, revise: {inherited.join(', ')}.
          </p>
        )}
      </div>

      {GROUP_ORDER.map((group) => {
        const inGroup = sortFields(fields.filter((field) => field.group === group))
        if (inGroup.length === 0) return null
        const editable = inGroup.filter((field) => field.editor.kind !== 'readonly')
        // Dica comum a todos os campos editáveis da seção: mostrada uma vez só.
        const hints = new Set(editable.map((field) => field.hint))
        const shared = editable.length > 1 && hints.size === 1 ? [...hints][0] : null
        const compact = group === 'geometry' && editable.length === inGroup.length && editable.every((field) => field.editor.kind === 'integer')
        const items = inGroup.map((field) => (
          <PropertyField
            key={`${element.id}:${field.attrIndex}:${field.editor.kind}`}
            field={field}
            originalRaw={originalRaw(field.attrIndex)}
            added={!isNew && element.category !== 'table-column' && originalRaw(field.attrIndex) === null}
            onRemoveAdded={() => onRemoveAdded(field.name)}
            newline={newline}
            onCommit={onCommit}
            onRevert={onCommit}
            compact={compact}
            hideHint={shared !== null}
          />
        ))
        return (
          <Section key={group} title={GROUP_LABELS[group]} open={group !== 'readonly' || !support.editable}>
            {compact ? <div className="grid grid-cols-2 gap-x-3 px-3">{items}</div> : items}
            {shared && <p className="px-3 pt-0.5 text-[11px] text-ink-faint">{shared}</p>}
            {group === 'geometry' && (
              <p data-testid="native-unit" className="px-3 pt-0.5 text-[11px] text-ink-faint">
                Unidade: {unitLabel}
              </p>
            )}
          </Section>
        )
      })}

      {absent.length > 0 && (
        <Section title={`Propriedades ausentes no SRD (${absent.length})`} open={false}>
          <p className="px-3 pb-1 text-[11px] text-ink-faint">
            Não existem neste controle. Informar um valor inclui o atributo ao fim da instrução, entre aspas; Ctrl+Z desfaz.
          </p>
          {absent.map((entry) => (
            <AbsentField key={`${element.id}:absent:${entry.name}`} entry={entry} onInsert={onInsert} />
          ))}
        </Section>
      )}

      <Section title="Informações" open={false}>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 px-4">
          <Field label="Instrução" value={element.keyword} mono />
          <Field label="Tipo" value={kindLabel(element)} />
          <Field label="Nome" value={element.name} />
          {element.band !== null && <Field label="Banda" value={element.band} mono />}
          <Field label={element.span ? 'Linha no arquivo' : 'Linha (na árvore)'} value={COUNT.format(element.line)} />
          <Field label="Origem no SRD" value={element.span ? spanText(element.span) : 'posição exata não disponível'} muted={!element.span} />
          <Field label="Representação" value={representation(element)} />
          {hasGeometry && <GeometryFields element={element} />}
        </dl>
      </Section>

      <div className="space-y-4 px-4 pt-3">
        {tableColumn && (
          <section aria-label="Campo de dados" className="text-sm">
            <h4 className="mb-1 font-medium text-ink">Campo de dados</h4>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-0.5">
              <Field label="Campo" value={field?.name ?? tableColumn.name} mono />
              <Field label="id" value={field ? String(field.index) : null} mono />
              <Field label="Tipo" value={field?.type ?? null} mono />
            </dl>
            {field && field.usages.length > 1 && (
              <p data-testid="field-instances" className="mt-1 text-xs text-ink">
                {COUNT.format(field.usages.length)} objetos visuais mostram este campo:{' '}
                {field.usages.map((id, index) => {
                  const other = elementsById.get(id)
                  return (
                    <span key={id}>
                      {index > 0 && ', '}
                      {id === element.id ? (
                        <span className="font-medium">{other ? elementTitle(other) : id} (este)</span>
                      ) : (
                        <button type="button" className="focus-ring rounded text-accent-ink underline" onClick={() => onSelect(id)}>
                          {other ? `${elementTitle(other)}${other.band ? ` (${other.band})` : ''}` : id}
                        </button>
                      )}
                    </span>
                  )
                })}
                . Cada um tem nome, posição e propriedades próprios; todos apontam para o mesmo id.
              </p>
            )}
            <p className="mt-1 text-xs text-ink-faint">
              O objeto visual mostra este campo. Excluir a Column remove só o objeto; a definição continua em table(...) (RN-03).{' '}
              <button type="button" className="focus-ring rounded text-accent-ink underline" onClick={() => onSelect(tableColumn.id)}>
                Ver definição
              </button>
            </p>
          </section>
        )}

        {element.control === 'bitmap' && <ImageSource element={element} />}

        {references && <References scan={references} onSelect={onSelect} />}

        {outgoing && (outgoing.references.length > 0 || outgoing.unverified.length > 0) && <Outgoing scan={outgoing} onSelect={onSelect} />}

        {diagnostics.length > 0 && (
          <section aria-label="Limitações deste elemento">
            <h4 className="mb-1 font-medium text-ink">Limitações deste elemento ({COUNT.format(diagnostics.length)})</h4>
            <ul className="space-y-1">
              {diagnostics.map((diagnostic) => (
                <li key={diagnostic.id} className="flex items-start gap-2 text-sm">
                  <SeverityIcon severity={diagnostic.severity} />
                  <span className="min-w-0 break-words text-ink">{diagnostic.message}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {element.attrs ? (
          <details>
            <summary className="focus-ring cursor-pointer rounded font-medium text-ink">Atributos no documento de trabalho</summary>
            <div className="mt-2">
              <AttributesTable attrs={element.attrs} used={usedAttributes(element)} onFocusAttr={onFocusAttr} />
            </div>
          </details>
        ) : (
          <RawContent text={element.rawText ?? ''} />
        )}
      </div>
    </div>
  )
}

/** Geometria na ordem do protótipo (X, Y, Largura, Altura); os demais na ordem do arquivo. */
const GEOMETRY_ORDER = ['x', 'y', 'width', 'height', 'x1', 'y1', 'x2', 'y2']

function sortFields(fields: FieldModel[]): FieldModel[] {
  const rank = (field: FieldModel) => {
    const index = GEOMETRY_ORDER.indexOf(field.name.toLowerCase())
    return index < 0 ? GEOMETRY_ORDER.length : index
  }
  return [...fields].sort((a, b) => rank(a) - rank(b))
}

function References({ scan, onSelect }: { scan: ReferenceScan; onSelect: (id: string) => void }) {
  return (
    <section aria-label="Referências conhecidas" className="text-sm">
      <h4 className="mb-1 font-medium text-ink">Referências conhecidas ({COUNT.format(scan.references.length)})</h4>
      {scan.references.length === 0 ? (
        <p className="text-xs text-ink-muted">Nenhuma expressão conhecida do documento cita este nome.</p>
      ) : (
        <ul className="space-y-1">
          {scan.references.map((reference) => (
            <li key={`${reference.itemKey}:${reference.attr}:${reference.kind}`} className="text-xs text-ink">
              <button type="button" className="focus-ring rounded text-accent-ink underline" onClick={() => onSelect(reference.itemKey)}>
                {reference.keyword}
                {reference.ownerName ? ` ${reference.ownerName}` : ''}
              </button>{' '}
              <span className="code-text">{reference.attr}</span>: {REFERENCE_LABELS[reference.kind]}
            </li>
          ))}
        </ul>
      )}
      {scan.unverified.length > 0 && (
        <p className="mt-1 text-xs text-warning">
          {scan.unverified.length === 1 ? 'Uma expressão não pôde ser analisada' : `${COUNT.format(scan.unverified.length)} expressões não puderam ser analisadas`}
          : a lista pode estar incompleta.
        </p>
      )}
      <p className="mt-1 text-[11px] text-ink-faint">
        Analisa Compute, expressões ~t e group by, sem avaliar nada. SQL de table(...) e scripts do aplicativo não são verificados.
      </p>
    </section>
  )
}

/**
 * Origem da imagem do Bitmap (etapa 7): referência a arquivo ou conteúdo `$$HEX$$`. A imagem nunca
 * é carregada: caminhos não são abertos (sem rede e sem acesso a pastas do computador), e o
 * `$$HEX$$` não é decodificado (V-05 e F2-02 pendentes). Editar posição e demais atributos não
 * toca no valor de `filename`.
 */
function ImageSource({ element }: { element: LabElement }) {
  const file = findAttr(element.attrs, 'filename')
  let origin: string
  if (!file) origin = 'Sem filename: o SRD não informa a imagem.'
  else if (hasHexMarker(file.raw)) origin = 'Conteúdo codificado ($$HEX$$), preservado byte a byte; não é decodificado nem mostrado (V-05 e F2-02 pendentes).'
  else if (file.reading === 'expression') origin = 'Arquivo definido por expressão: preservado, não avaliado.'
  else if (file.value.trim() === '') origin = 'filename vazio: nenhuma imagem indicada.'
  else {
    const absolute = /^[A-Za-z]:[\\/]|^[\\/]{2}/.test(file.value)
    const extension = /\.([A-Za-z0-9]{2,4})$/.exec(file.value)?.[1]?.toLowerCase()
    origin = `Referência a arquivo externo${absolute ? ' (caminho absoluto)' : ' (caminho relativo ao aplicativo)'}${extension ? `, formato .${extension}` : ''}. O laboratório não abre o arquivo: o desenho mostra um marcador.`
  }
  return (
    <section aria-label="Origem da imagem" className="text-sm">
      <h4 className="mb-1 font-medium text-ink">Origem da imagem</h4>
      <p className="text-xs text-ink">{origin}</p>
      <p className="mt-1 text-[11px] text-ink-faint">Mover, redimensionar, duplicar ou mudar de banda preserva filename como está.</p>
    </section>
  )
}

function Outgoing({ scan, onSelect }: { scan: OutgoingScan; onSelect: (id: string) => void }) {
  return (
    <section aria-label="O que este elemento cita" className="text-sm">
      <h4 className="mb-1 font-medium text-ink">Cita ({COUNT.format(scan.references.length)})</h4>
      <ul className="space-y-1">
        {scan.references.map((reference) => (
          <li key={`${reference.name}:${reference.itemKey ?? 'campo'}`} className="text-xs text-ink">
            {reference.itemKey ? (
              <button type="button" className="focus-ring rounded text-accent-ink underline" onClick={() => onSelect(reference.itemKey!)}>
                {reference.keyword} {reference.name}
              </button>
            ) : (
              <span className="code-text">campo {reference.name}</span>
            )}
            : {reference.kinds.map((kind) => REFERENCE_LABELS[kind]).join('; ')}
          </li>
        ))}
      </ul>
      {scan.unverified.length > 0 && (
        <p className="mt-1 text-xs text-warning">Expressão não analisável em {scan.unverified.join(', ')}: a lista pode estar incompleta.</p>
      )}
    </section>
  )
}

function Section({ title, open, children }: { title: string; open: boolean; children: React.ReactNode }) {
  return (
    <details open={open} className="group border-b open:pb-1.5">
      <summary className="focus-ring-inset flex h-8 cursor-pointer list-none items-center gap-1 px-2 text-xs font-medium text-ink-muted hover:text-ink coarse:h-11 [&::-webkit-details-marker]:hidden">
        <ChevronRight size={14} aria-hidden className="text-ink-faint transition-transform group-open:rotate-90" />
        {title}
      </summary>
      {children}
    </details>
  )
}

function representation(element: LabElement): string {
  if (element.category === 'control') {
    return element.notDrawnReason ? `Não desenhado: ${element.notDrawnReason}` : 'Desenhado na visualização'
  }
  if (element.category === 'unrepresented') {
    return element.geometry
      ? `Só a área ocupada, tracejada: ${element.notDrawnReason}`
      : `Não desenhado: ${element.notDrawnReason}`
  }
  if (element.category === 'other') return 'Preservado pelo parser e não interpretado pelo laboratório'
  return 'Instrução sem representação gráfica própria'
}

function GeometryFields({ element }: { element: LabElement }) {
  const names =
    element.control === 'line'
      ? ['x1', 'y1', 'x2', 'y2']
      : ['x', 'y', 'width', 'height']
  const labels: Record<string, string> = { x: 'X', y: 'Y', width: 'Largura', height: 'Altura' }
  return (
    <>
      {names.map((name) => {
        const read = integerAttr(element.attrs, name)
        const value =
          read.status === 'ok'
            ? COUNT.format(read.value)
            : read.status === 'missing'
              ? 'ausente no SRD'
              : `não interpretado (${READING_LABELS[read.reading]})`
        return <Field key={name} label={labels[name] ?? name.toUpperCase()} value={value} muted={read.status !== 'ok'} />
      })}
    </>
  )
}

function Field({ label, value, mono, muted }: { label: string; value: string | null; mono?: boolean; muted?: boolean }) {
  return (
    <>
      <dt className="text-ink-muted">{label}</dt>
      <dd className={value === null || muted ? 'text-ink-faint' : mono ? 'code-text break-all text-ink' : 'break-words text-ink'}>
        {value ?? 'não informado'}
      </dd>
    </>
  )
}

function spanText(span: SourceSpan): string {
  const start = `linha ${COUNT.format(span.line)}, coluna ${COUNT.format(span.column)}`
  return span.endLine === span.line
    ? `${start} até a coluna ${COUNT.format(span.endColumn)}`
    : `${start} até a linha ${COUNT.format(span.endLine)}, coluna ${COUNT.format(span.endColumn)}`
}

function SeverityIcon({ severity }: { severity: LabDiagnostic['severity'] }) {
  const common = 'mt-0.5 size-4 shrink-0'
  if (severity === 'error') return <OctagonX aria-label="Erro" className={`${common} text-danger`} />
  if (severity === 'warning') return <AlertTriangle aria-label="Aviso" className={`${common} text-warning`} />
  return <Info aria-label="Informação" className={`${common} text-ink-faint`} />
}

function AttributesTable({
  attrs,
  used,
  onFocusAttr,
}: {
  attrs: readonly LabAttr[]
  used: ReadonlySet<string>
  onFocusAttr: (index: number) => void
}) {
  return (
    <div>
      <h4 className="mb-1 font-medium text-ink">Atributos ({COUNT.format(attrs.length)})</h4>
      <p className="mb-1 text-xs text-ink-faint">
        Na ordem do arquivo. O laboratório não tem catálogo de propriedades do PowerBuilder: um atributo que ele não usa
        aparece como &ldquo;não usado na visualização&rdquo;, sem afirmar que seja desconhecido.
      </p>
      {attrs.length === 0 ? (
        <p className="text-ink-muted">Instrução sem atributos.</p>
      ) : (
        <table className="w-full table-fixed border-collapse text-sm">
          <thead>
            <tr className="text-left text-xs text-ink-faint">
              <th scope="col" className="w-2/5 pb-1 font-medium">Nome</th>
              <th scope="col" className="pb-1 font-medium">Valor</th>
            </tr>
          </thead>
          <tbody>
            {attrs.map((attr, index) => (
              <tr key={`${attr.name}-${index}`} className="border-t align-top">
                <th scope="row" className="code-text break-all py-1 pr-2 text-left font-normal text-ink">
                  {attr.name}
                </th>
                <td className="py-1">
                  <AttrValue attr={attr} used={used.has(attr.name.toLowerCase())} onFocus={() => onFocusAttr(index)} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}

function AttrValue({ attr, used, onFocus }: { attr: LabAttr; used: boolean; onFocus: () => void }) {
  const parts = splitExpression(attr)
  const differs = attr.value !== attr.raw
  return (
    <div className="min-w-0 space-y-0.5">
      {parts ? (
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-xs">
          <dt className="text-ink-faint">padrão</dt>
          <dd>
            <ValueText text={parts.defaultValue} />
          </dd>
          <dt className="text-ink-faint">expressão</dt>
          <dd>
            <ValueText text={parts.expression} />
          </dd>
        </dl>
      ) : (
        <ValueText text={attr.value} />
      )}
      <span className="block text-xs text-ink-faint">
        {READING_LABELS[attr.reading]}
        {attr.reading === 'integer' ? ` · número ${COUNT.format(Number.parseInt(attr.value, 10))}` : ''}
        {used ? ' · usado na visualização' : ' · não usado na visualização'}
        {hasHexMarker(attr.raw) ? ' · contém $$HEX$$ não decodificado' : ''}
      </span>
      {differs && (
        <details className="text-xs">
          <summary className="cursor-pointer text-ink-faint">Valor no arquivo</summary>
          <ValueText text={attr.raw} />
        </details>
      )}
      {attr.span && (
        <button type="button" className="focus-ring rounded text-xs text-accent-ink underline" onClick={onFocus}>
          Ver na origem (linha {COUNT.format(attr.span.line)}, coluna {COUNT.format(attr.span.column)})
        </button>
      )}
    </div>
  )
}

/** Texto do arquivo como texto: valores longos ou com quebra ficam em caixa rolável. */
function ValueText({ text }: { text: string }) {
  const long = text.length > 80 || text.includes('\n') || text.includes('\r')
  if (text === '') return <span className="text-xs text-ink-faint">(vazio)</span>
  return long ? (
    <pre className="code-text max-h-40 overflow-auto whitespace-pre-wrap break-all rounded bg-raised p-1 text-ink">{text}</pre>
  ) : (
    <span className="code-text break-all text-ink">{text}</span>
  )
}

function RawContent({ text }: { text: string }) {
  const cut = text.length > RAW_LIMIT
  return (
    <div>
      <h4 className="mb-1 font-medium text-ink">Conteúdo bruto</h4>
      <p className="mb-1 text-xs text-ink-faint">Guardado pelo parser sem divisão em atributos.</p>
      <pre className="code-text max-h-60 overflow-auto whitespace-pre-wrap break-all rounded bg-raised p-2 text-ink">
        {cut ? text.slice(0, RAW_LIMIT) : text}
      </pre>
      {cut && (
        <p className="mt-1 text-xs text-ink-faint">
          Mostrados {COUNT.format(RAW_LIMIT)} de {COUNT.format(text.length)} caracteres.
        </p>
      )}
    </div>
  )
}
