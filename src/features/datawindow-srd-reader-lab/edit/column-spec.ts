import { parse, print, type SrdItem, type SrdTree } from '@/features/datawindow-editor/syntax'
import { checkRaw, decodeInteger, decodeText, encodeText, type CodecResult } from './codecs'

/**
 * Especificação de Column no SRD, usada pelos Padrões de DataWindow: nomes e formas dos atributos
 * de estilo de edição, e a escrita de `initial`, `validation` e `validationmsg` na definição da
 * coluna em `table(...)`.
 *
 * Formas gravadas (formas assumidas, as mesmas das fixtures fictícias do projeto; a confirmar na
 * V-01): inteiros e `yes`/`no` sem aspas; textos entre aspas; nomes de objeto
 * (`dddw.name`, `dddw.displaycolumn`, `dddw.datacolumn`) sem aspas. Nada é avaliado.
 */

export type EditFamily = 'edit' | 'editmask' | 'ddlb' | 'dddw' | 'checkbox' | 'radiobuttons'

export const EDIT_FAMILIES: readonly EditFamily[] = ['edit', 'editmask', 'ddlb', 'dddw', 'checkbox', 'radiobuttons']

/** Os mesmos prefixos de `EDIT_STYLE_PREFIXES` (`properties.ts`), sem importar o catálogo. */
const EDIT_STYLE_PREFIXES: readonly string[] = EDIT_FAMILIES.map((family) => `${family}.`)

export const FAMILY_LABELS: Record<EditFamily, string> = {
  edit: 'Edit',
  editmask: 'EditMask',
  ddlb: 'DropDownListBox',
  dddw: 'DropDownDW',
  checkbox: 'CheckBox',
  radiobuttons: 'RadioButtons',
}

export type SpecValueKind = 'int' | 'yesno' | 'case' | 'ident' | 'text'

export interface SpecAttr {
  readonly name: string
  readonly kind: SpecValueKind
  /** Família do estilo de edição; `null` para atributos de qualquer Column (TAG). */
  readonly family: EditFamily | null
  readonly label: string
}

const yesno = (family: EditFamily, suffix: string, label: string): SpecAttr => ({ name: `${family}.${suffix}`, kind: 'yesno', family, label })

/** Atributos de controle que os padrões podem gravar. Fora desta lista, nada é incluído. */
export const CONTROL_SPEC_ATTRS: readonly SpecAttr[] = [
  { name: 'tag', kind: 'text', family: null, label: 'TAG' },
  { name: 'edit.limit', kind: 'int', family: 'edit', label: 'Limite' },
  { name: 'edit.case', kind: 'case', family: 'edit', label: 'Maiúsculas/minúsculas' },
  yesno('edit', 'autoselect', 'Auto Selection'),
  yesno('edit', 'nilisnull', 'Empty String is null'),
  yesno('edit', 'required', 'Required'),
  yesno('edit', 'focusrectangle', 'Focus Rectangle'),
  { name: 'editmask.mask', kind: 'text', family: 'editmask', label: 'Máscara' },
  yesno('editmask', 'required', 'Required'),
  yesno('editmask', 'focusrectangle', 'Focus Rectangle'),
  { name: 'ddlb.limit', kind: 'int', family: 'ddlb', label: 'Limite' },
  yesno('ddlb', 'allowedit', 'Allow Editing'),
  { name: 'ddlb.case', kind: 'case', family: 'ddlb', label: 'Maiúsculas/minúsculas' },
  yesno('ddlb', 'useasborder', 'Always Show Arrow'),
  yesno('ddlb', 'nilisnull', 'Empty String is null'),
  yesno('ddlb', 'required', 'Required'),
  yesno('ddlb', 'vscrollbar', 'V Scroll Bar'),
  { name: 'dddw.name', kind: 'ident', family: 'dddw', label: 'DataWindow da lista' },
  { name: 'dddw.displaycolumn', kind: 'ident', family: 'dddw', label: 'Display Column (exibida)' },
  { name: 'dddw.datacolumn', kind: 'ident', family: 'dddw', label: 'Data Column (gravada)' },
  { name: 'dddw.percentwidth', kind: 'int', family: 'dddw', label: 'Largura da lista (%)' },
  { name: 'dddw.lines', kind: 'int', family: 'dddw', label: 'Linhas da lista' },
  { name: 'dddw.limit', kind: 'int', family: 'dddw', label: 'Limite' },
  yesno('dddw', 'allowedit', 'Allow Editing'),
  { name: 'dddw.case', kind: 'case', family: 'dddw', label: 'Maiúsculas/minúsculas' },
  yesno('dddw', 'useasborder', 'Always Show Arrow'),
  yesno('dddw', 'nilisnull', 'Empty String is null'),
  yesno('dddw', 'required', 'Required'),
  yesno('dddw', 'vscrollbar', 'V Scroll Bar'),
  { name: 'checkbox.text', kind: 'text', family: 'checkbox', label: 'Texto da caixa' },
  { name: 'checkbox.on', kind: 'text', family: 'checkbox', label: 'Valor marcado' },
  { name: 'checkbox.off', kind: 'text', family: 'checkbox', label: 'Valor desmarcado' },
  yesno('checkbox', 'scale', 'Scale'),
  yesno('checkbox', 'threed', '3D Look'),
  yesno('checkbox', 'lefttext', 'Left Text'),
  { name: 'radiobuttons.columns', kind: 'int', family: 'radiobuttons', label: 'Column Across' },
  yesno('radiobuttons', 'scale', 'Scale Circles'),
  yesno('radiobuttons', 'threed', '3D Look'),
  yesno('radiobuttons', 'lefttext', 'Left Text'),
]

const SPEC_BY_NAME = new Map(CONTROL_SPEC_ATTRS.map((attr) => [attr.name, attr]))

export function specAttr(name: string): SpecAttr | undefined {
  return SPEC_BY_NAME.get(name.toLowerCase())
}

/** Atributos que a definição de coluna em `table(...)` pode receber. Nenhum outro é tocado. */
export const TABLE_SPEC_ATTRS = ['initial', 'validation', 'validationmsg'] as const
export type TableSpecAttr = (typeof TABLE_SPEC_ATTRS)[number]

/** Família de estilo de edição declarada pelos atributos (o primeiro prefixo encontrado). */
export function familyOfNames(names: Iterable<string>): EditFamily | null {
  for (const name of names) {
    const lower = name.toLowerCase()
    const prefix = EDIT_STYLE_PREFIXES.find((candidate) => lower.startsWith(candidate))
    if (prefix) return prefix.slice(0, -1) as EditFamily
  }
  return null
}

function familyOfName(name: string): EditFamily | null {
  return familyOfNames([name])
}

/**
 * Pode ser incluído numa instrução desta palavra-chave pelos padrões? Column: os atributos da
 * lista; Text e Compute: só `tag`. A família é conferida à parte (`familyConflict`).
 */
export function isSpecInsertable(keyword: string, name: string): boolean {
  const lower = keyword.toLowerCase()
  const attr = specAttr(name)
  if (!attr) return false
  if (lower === 'column') return true
  return (lower === 'text' || lower === 'compute') && attr.name === 'tag'
}

/** Incluir `name` misturaria estilos de edição na instrução? */
export function familyConflict(existingNames: Iterable<string>, name: string): string | null {
  const incoming = familyOfName(name)
  if (!incoming) return null
  const current = familyOfNames(existingNames)
  if (current && current !== incoming) return `${name} é do estilo ${FAMILY_LABELS[incoming]}, e a Column usa ${FAMILY_LABELS[current]}`
  return null
}

const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/

/** Valor do usuário → forma do SRD, conferida pelo parser. */
export function encodeSpec(kind: SpecValueKind, name: string, value: string): CodecResult {
  const trimmed = value.trim()
  let raw: string
  switch (kind) {
    case 'int':
      if (!/^\d+$/.test(trimmed)) return { ok: false, error: 'informe um número inteiro não negativo' }
      raw = trimmed
      break
    case 'yesno':
      if (trimmed !== 'yes' && trimmed !== 'no') return { ok: false, error: 'valor deve ser yes ou no' }
      raw = trimmed
      break
    case 'case':
      if (!['any', 'upper', 'lower'].includes(trimmed)) return { ok: false, error: 'valor deve ser any, upper ou lower' }
      raw = trimmed
      break
    case 'ident':
      if (!IDENT.test(trimmed)) return { ok: false, error: 'informe um nome de objeto (letras, números e _)' }
      raw = trimmed
      break
    case 'text': {
      const encoded = encodeText(value, '""')
      if (!encoded.ok) return encoded
      raw = encoded.raw
      break
    }
  }
  return checkRaw(name, raw)
}

/** Valor do SRD → forma comparável (sem aspas; `yes`/`no` e caixa em minúsculas). `null` se for expressão. */
export function decodeSpec(kind: SpecValueKind, raw: string): string | null {
  const quoted = raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')
  if (quoted && raw.slice(1, -1).includes('~t')) return null
  switch (kind) {
    case 'int':
      return decodeInteger(raw)
    case 'yesno':
    case 'case':
      return (quoted ? raw.slice(1, -1) : raw).toLowerCase()
    case 'ident':
      return quoted ? raw.slice(1, -1) : raw
    case 'text':
      return quoted ? decodeText(raw) : raw
  }
}

// ── table(column=(...)) ──────────────────────────────────────────────────────

export class SpecError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SpecError'
  }
}

interface TableColumnRef {
  readonly table: SrdItem
  readonly attrIndex: number
  readonly column: SrdItem
}

function tableColumnRef(tree: SrdTree, fieldIndex: number): TableColumnRef {
  const table = tree.items.find((item) => item.keyword.toLowerCase() === 'table')
  if (!table || table.body.kind !== 'attrs') throw new SpecError('o documento não tem table(...)')
  let seen = 0
  for (let index = 0; index < table.body.attrs.length; index++) {
    const attr = table.body.attrs[index]
    if (attr.name.toLowerCase() !== 'column') continue
    seen++
    if (seen !== fieldIndex) continue
    const parsed = parse(`column${attr.raw}`)
    const column = parsed.items.length === 1 && parsed.tail === '' ? parsed.items[0] : null
    if (!column || column.lead !== '' || column.body.kind !== 'attrs') throw new SpecError('a definição da coluna não pôde ser dividida pelo parser')
    // Sem perda: a definição reimpressa precisa ser idêntica antes de qualquer troca.
    if (print({ items: [column], tail: '' }) !== `column${attr.raw}`) throw new SpecError('a definição da coluna não se reconstrói idêntica')
    return { table, attrIndex: index, column }
  }
  throw new SpecError('campo inexistente em table(...)')
}

/** Valor bruto de `initial`, `validation` ou `validationmsg` na definição do campo; `null` se ausente. */
export function tableColumnAttr(tree: SrdTree, fieldIndex: number, name: TableSpecAttr): string | null {
  try {
    const { column } = tableColumnRef(tree, fieldIndex)
    if (column.body.kind !== 'attrs') return null
    return column.body.attrs.find((attr) => attr.name.toLowerCase() === name)?.raw ?? null
  } catch {
    return null
  }
}

/**
 * Grava um dos três atributos na definição do campo: troca o valor, ou acrescenta ao fim da
 * definição com o espaço do último atributo. O resto da definição e de `table(...)` fica igual.
 */
export function writeTableColumnAttr(tree: SrdTree, fieldIndex: number, name: TableSpecAttr, raw: string): SrdTree {
  if (!(TABLE_SPEC_ATTRS as readonly string[]).includes(name)) throw new SpecError(`${name} não pode ser gravado em table(...)`)
  const check = checkRaw(name, raw)
  if (!check.ok) throw new SpecError(`${name}: ${check.error}`)
  const { table, attrIndex, column } = tableColumnRef(tree, fieldIndex)
  if (column.body.kind !== 'attrs' || table.body.kind !== 'attrs') throw new SpecError('instrução sem atributos')
  const attrs = column.body.attrs
  const existing = attrs.findIndex((attr) => attr.name.toLowerCase() === name)
  let nextAttrs
  if (existing >= 0) {
    if (attrs[existing].raw === raw) return tree
    nextAttrs = attrs.map((attr, index) => (index === existing ? { ...attr, raw } : attr))
  } else {
    const last = attrs.at(-1)
    const lead = last && /^[ \t]+$/.test(last.lead) ? last.lead : ' '
    nextAttrs = [...attrs, { lead, name, separator: '=', raw }]
  }
  const nextColumn: SrdItem = { ...column, body: { ...column.body, attrs: nextAttrs } }
  const columnRaw = print({ items: [nextColumn], tail: '' }).slice('column'.length)
  const columnCheck = checkRaw('column', columnRaw)
  if (!columnCheck.ok) throw new SpecError(`definição da coluna: ${columnCheck.error}`)
  const tableAttrs = table.body.attrs.map((attr, index) => (index === attrIndex ? { ...attr, raw: columnRaw } : attr))
  const nextTable: SrdItem = { ...table, body: { ...table.body, attrs: tableAttrs } }
  return { items: tree.items.map((item) => (item === table ? nextTable : item)), tail: tree.tail }
}

// ── Troca de estilo de edição ────────────────────────────────────────────────

export interface SpecValue {
  readonly name: string
  readonly raw: string
}

/** Atributos mínimos para o estilo funcionar sem inventar nada. */
export const FAMILY_REQUIRED: Record<EditFamily, readonly string[]> = {
  edit: [],
  editmask: ['editmask.mask'],
  ddlb: [],
  dddw: ['dddw.name', 'dddw.displaycolumn', 'dddw.datacolumn'],
  checkbox: ['checkbox.on', 'checkbox.off'],
  radiobuttons: ['radiobuttons.columns'],
}

/** Por que a Column não pode receber a família (lista de opções ausente), ou `null`. */
export function familyProblem(keyword: string, attrs: readonly { readonly name: string; readonly raw: string }[], family: EditFamily): string | null {
  if (keyword.toLowerCase() !== 'column') return 'só Column tem estilo de edição'
  if (family === 'ddlb' || family === 'radiobuttons') {
    const values = attrs.find((attr) => attr.name.toLowerCase() === 'values')
    if (!values || !values.raw.startsWith('"') || values.raw.slice(1, -1).trim() === '') {
      return 'a Column não tem lista de opções (values) literal; as opções nunca são inventadas: configure-as no PowerBuilder'
    }
  }
  return null
}

/**
 * Troca o estilo de edição de uma Column: uma instrução nova (identidade `key`), na mesma posição,
 * com os mesmos atributos fora os do estilo anterior, seguidos dos atributos do novo estilo. A
 * exportação registra uma exclusão e uma inclusão (decisão 5 do plano de Padrões).
 */
export function replaceEditFamily(tree: SrdTree, itemKey: string, family: EditFamily, values: readonly SpecValue[], key: string): SrdTree {
  const position = tree.items.findIndex((item) => item.key === itemKey)
  if (position < 0) throw new SpecError('elemento inexistente no documento')
  const item = tree.items[position]
  if (item.body.kind !== 'attrs') throw new SpecError('instrução sem atributos')
  const problem = familyProblem(item.keyword, item.body.attrs, family)
  if (problem) throw new SpecError(problem)
  const names = new Set<string>()
  for (const value of values) {
    const attr = specAttr(value.name)
    if (!attr || attr.family !== family) throw new SpecError(`${value.name} não pertence ao estilo ${FAMILY_LABELS[family]}`)
    if (names.has(attr.name)) throw new SpecError(`${value.name} repetido`)
    names.add(attr.name)
    const check = checkRaw(attr.name, value.raw)
    if (!check.ok) throw new SpecError(`${value.name}: ${check.error}`)
  }
  const missing = FAMILY_REQUIRED[family].filter((name) => !names.has(name))
  if (missing.length > 0) throw new SpecError(`faltam ${missing.join(', ')} para o estilo ${FAMILY_LABELS[family]}`)
  const kept = item.body.attrs.filter((attr) => !EDIT_STYLE_PREFIXES.some((prefix) => attr.name.toLowerCase().startsWith(prefix)))
  const last = kept.at(-1)
  const lead = last && /^[ \t]+$/.test(last.lead) ? last.lead : ' '
  const separator = last && /^[ \t]*=[ \t]*$/.test(last.separator) ? last.separator : '='
  const added = values.map((value) => ({ lead, name: value.name, separator, raw: value.raw }))
  const next: SrdItem = { ...item, key, body: { ...item.body, attrs: [...kept, ...added] } }
  const items = [...tree.items]
  items[position] = next
  return { items, tail: tree.tail }
}
