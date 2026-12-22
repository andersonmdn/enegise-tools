import { parse, print, type SrdAttr, type SrdItem, type SrdTree } from '@/features/datawindow-editor/syntax'
import { treeOffsets } from '../model/source'
import type { Geometry } from '../model/types'
import { checkRaw, decodeInteger, encodeInteger, encodeText, isIntegerRaw } from './codecs'
import { translate } from './layout'
import { isInsertable } from './properties'
import { brokenReference } from './references'
import type { AttrDiff } from './tree-edit'

/**
 * Operações estruturais do laboratório (experimental, etapa 5), sobre a árvore fiel do parser.
 *
 * Além de trocar valores, o laboratório pode agora:
 * - acrescentar um atributo do catálogo de inclusão **ao fim** dos atributos de um controle;
 * - acrescentar instruções de controle copiadas de um controle do mesmo tipo do próprio arquivo;
 * - remover instruções de controle.
 *
 * Nada aqui reordena instruções existentes, toca no conteúdo de outras instruções ou mexe em
 * espaços, nomes e separadores de atributos que já existiam. `compareTrees` confere essas regras
 * antes da exportação, e `expectedText` monta o texto esperado a partir do texto original.
 */

/** Operação recusada: a mensagem vai para a tela; nunca cita valores do documento. */
export class StructureError extends Error {
  constructor(reason: string) {
    super(reason)
    this.name = 'StructureError'
  }
}

/** Controles que o laboratório desenha: os únicos que podem ser removidos. */
export const REMOVABLE_KEYWORDS: readonly string[] = [
  'text',
  'column',
  'compute',
  'line',
  'rectangle',
  'roundrectangle',
  'ellipse',
  'bitmap',
  'button',
  'groupbox',
]

/**
 * Controles que podem ser duplicados. Column fica de fora: duas colunas visuais para a mesma
 * definição (`id`) não têm regra comprovada (DP-09).
 */
export const DUPLICABLE_KEYWORDS: readonly string[] = [
  'text',
  'compute',
  'line',
  'rectangle',
  'roundrectangle',
  'ellipse',
  'button',
  'groupbox',
  'bitmap',
]

/**
 * Controles que podem ser acrescentados ao documento: os duplicáveis e, desde a etapa 6, Column
 * criada para um campo existente de `table(...)` que ainda não tem objeto visual (RN-04).
 */
export const ADDABLE_KEYWORDS: readonly string[] = [...DUPLICABLE_KEYWORDS, 'column']

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/

function attrsOf(item: SrdItem): readonly SrdAttr[] {
  if (item.body.kind !== 'attrs') throw new StructureError('instrução sem atributos')
  return item.body.attrs
}

function withAttrs(item: SrdItem, attrs: readonly SrdAttr[]): SrdItem {
  if (item.body.kind !== 'attrs') throw new StructureError('instrução sem atributos')
  return { ...item, body: { ...item.body, attrs } }
}

export function attrIndexOf(item: SrdItem, name: string): number {
  if (item.body.kind !== 'attrs') return -1
  const lower = name.toLowerCase()
  return item.body.attrs.findIndex((attr) => attr.name.toLowerCase() === lower)
}

export function attrRaw(item: SrdItem, name: string): string | null {
  const index = attrIndexOf(item, name)
  return index < 0 ? null : (item.body as { attrs: readonly SrdAttr[] }).attrs[index].raw
}

/** Valor de `name` sem aspas (nomes costumam vir sem elas). */
export function nameOf(item: SrdItem): string | null {
  const raw = attrRaw(item, 'name')
  if (raw === null) return null
  return raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2 ? raw.slice(1, -1) : raw
}

function validate(name: string, raw: string): void {
  const check = checkRaw(name, raw)
  if (!check.ok) throw new StructureError(`${name}: ${check.error}`)
}

/** Troca o valor do atributo na posição indicada, conferindo o nome. */
export function setAttrAt(item: SrdItem, attrIndex: number, name: string, raw: string): SrdItem {
  const attrs = attrsOf(item)
  const attr = attrs[attrIndex]
  if (!attr || attr.name !== name) throw new StructureError(`atributo ${name} não encontrado`)
  if (attr.raw === raw) return item
  validate(name, raw)
  const next = [...attrs]
  next[attrIndex] = { ...attr, raw }
  return withAttrs(item, next)
}

/**
 * Grava `name`: troca o valor se o atributo existe; senão acrescenta ao fim, com o espaço e o
 * separador usados pelo último atributo da instrução. Só acrescenta atributos do catálogo de
 * inclusão (`allowInsert` desliga a conferência para cópias de modelo, que já vêm do arquivo).
 */
export function writeAttr(item: SrdItem, name: string, raw: string, options: { allowInsert?: boolean } = {}): SrdItem {
  const index = attrIndexOf(item, name)
  const attrs = attrsOf(item)
  if (index >= 0) return setAttrAt(item, index, attrs[index].name, raw)
  if (!options.allowInsert && !isInsertable(item.keyword, name)) {
    throw new StructureError(`${name} não pode ser incluído em ${item.keyword}: fora do catálogo de inclusão`)
  }
  validate(name, raw)
  const last = attrs.at(-1)
  const lead = last && /^[ \t]+$/.test(last.lead) ? last.lead : ' '
  const separator = last && /^[ \t]*=[ \t]*$/.test(last.separator) ? last.separator : '='
  return withAttrs(item, [...attrs, { lead, name, separator, raw }])
}

/** Remove um atributo; quem chama garante que ele foi incluído nesta sessão. */
export function removeAttr(item: SrdItem, name: string): SrdItem {
  const index = attrIndexOf(item, name)
  if (index < 0) return item
  return withAttrs(item, attrsOf(item).filter((_, position) => position !== index))
}

/** Aplica `change` a cada instrução indicada; as demais continuam as mesmas referências. */
export function patchItems(tree: SrdTree, keys: Iterable<string>, change: (item: SrdItem) => SrdItem): SrdTree {
  const wanted = new Set(keys)
  let touched = false
  const items = tree.items.map((item) => {
    if (!wanted.has(item.key)) return item
    wanted.delete(item.key)
    const next = change(item)
    if (next !== item) touched = true
    return next
  })
  if (wanted.size > 0) throw new StructureError('elemento inexistente no documento')
  return touched ? { items, tail: tree.tail } : tree
}

export function removeItems(tree: SrdTree, keys: Iterable<string>): SrdTree {
  const wanted = new Set(keys)
  for (const item of tree.items) {
    if (!wanted.has(item.key)) continue
    const reason = removalProblem(item)
    if (reason) throw new StructureError(reason)
  }
  const items = tree.items.filter((item) => !wanted.has(item.key))
  if (items.length === tree.items.length) return tree
  return { items, tail: tree.tail }
}

/** Insere as instruções logo depois de `afterKey`. */
export function insertItems(tree: SrdTree, afterKey: string, added: readonly SrdItem[]): SrdTree {
  if (added.length === 0) return tree
  const position = tree.items.findIndex((item) => item.key === afterKey)
  if (position < 0) throw new StructureError('posição de inserção inexistente')
  return { items: [...tree.items.slice(0, position + 1), ...added, ...tree.items.slice(position + 1)], tail: tree.tail }
}

/** Última instrução com `band`: um controle novo entra depois dela, por cima dos demais no desenho. */
export function lastControlKey(tree: SrdTree): string | null {
  for (let index = tree.items.length - 1; index >= 0; index--) {
    if (attrRaw(tree.items[index], 'band') !== null) return tree.items[index].key
  }
  return null
}

/** Quebra de linha antes de uma instrução nova: a do modelo, senão a primeira que houver no arquivo. */
export function leadFor(tree: SrdTree, template: SrdItem): string {
  if (/[\r\n]/.test(template.lead)) return template.lead
  return tree.items.find((item) => /[\r\n]/.test(item.lead))?.lead ?? '\n'
}

/** Nomes já usados no documento, em minúsculas (RN-06). */
export function usedNames(tree: SrdTree): Set<string> {
  const names = new Set<string>()
  for (const item of tree.items) {
    const name = nameOf(item)
    if (name) names.add(name.toLowerCase())
  }
  return names
}

/**
 * Nome novo, único e válido como identificador: `base_1`, `base_2`... A base é o nome do
 * modelo sem um sufixo `_N`, ou a palavra-chave. `taken` é atualizado.
 */
export function uniqueName(base: string | null, keyword: string, taken: Set<string>): string {
  let stem = (base ?? '').replace(/_\d+$/, '')
  if (!IDENTIFIER.test(stem)) stem = keyword.toLowerCase()
  for (let n = 1; ; n++) {
    const candidate = `${stem}_${n}`
    if (!taken.has(candidate.toLowerCase())) {
      taken.add(candidate.toLowerCase())
      return candidate
    }
  }
}

/**
 * Cópia de um controle com identidade nova. Mantém todos os atributos do modelo, como o
 * PowerBuilder os gravou; troca o nome (se houver) por um nome único, na mesma forma de aspas.
 */
export function cloneControl(
  tree: SrdTree,
  template: SrdItem,
  key: string,
  taken: Set<string>,
  allowed: readonly string[] = DUPLICABLE_KEYWORDS,
): SrdItem {
  if (!allowed.includes(template.keyword.toLowerCase())) {
    throw new StructureError(`${template.keyword} não pode ser copiado: sem regra comprovada para um segundo objeto igual`)
  }
  if (attrRaw(template, 'band') === null) throw new StructureError('o modelo não tem banda')
  let item: SrdItem = { ...template, key, lead: leadFor(tree, template) }
  const nameRaw = attrRaw(template, 'name')
  if (nameRaw !== null) {
    const name = uniqueName(nameOf(template), template.keyword, taken)
    item = writeAttr(item, 'name', nameRaw.startsWith('"') ? `"${name}"` : name)
  }
  return item
}

export function removalProblem(item: SrdItem): string | null {
  if (!REMOVABLE_KEYWORDS.includes(item.keyword.toLowerCase())) {
    return `${item.keyword}(...) não pode ser excluído: só controles desenhados (bandas, grupos, fonte de dados e demais instruções ficam)`
  }
  if (attrRaw(item, 'band') === null) return `${item.keyword}(...) sem banda não pode ser excluído`
  return null
}

// ── Geometria, duplicação e criação ─────────────────────────────────────────

const BOX_ATTRS = ['x', 'y', 'width', 'height'] as const
const LINE_ATTRS = ['x1', 'y1', 'x2', 'y2'] as const

/** Geometria literal da instrução (inteiros); `null` quando falta ou não é inteiro literal. */
export function readGeometry(item: SrdItem): Geometry | null {
  const line = item.keyword.toLowerCase() === 'line'
  const values: number[] = []
  for (const name of line ? LINE_ATTRS : BOX_ATTRS) {
    const raw = attrRaw(item, name)
    if (raw === null || !isIntegerRaw(raw)) return null
    values.push(Number.parseInt(decodeInteger(raw), 10))
  }
  const [a, b, c, d] = values
  return line ? { kind: 'line', x1: a, y1: b, x2: c, y2: d } : { kind: 'box', x: a, y: b, width: c, height: d }
}

/**
 * Grava a geometria em valores nativos inteiros, na forma de aspas de cada valor atual. Os
 * atributos precisam existir: geometria nunca é incluída.
 */
export function writeGeometry(item: SrdItem, geometry: Geometry): SrdItem {
  const entries: [string, number][] =
    geometry.kind === 'box'
      ? [['x', geometry.x], ['y', geometry.y], ['width', geometry.width], ['height', geometry.height]]
      : [['x1', geometry.x1], ['y1', geometry.y1], ['x2', geometry.x2], ['y2', geometry.y2]]
  let next = item
  for (const [name, value] of entries) {
    const raw = attrRaw(next, name)
    if (raw === null) throw new StructureError(`${name} ausente: a geometria não pode ser gravada`)
    const encoded = encodeInteger(String(Math.round(value)), raw)
    if (!encoded.ok) throw new StructureError(`${name}: ${encoded.error}`)
    next = writeAttr(next, name, encoded.raw)
  }
  return next
}

/** Cada geometria nova na sua instrução; uma operação só. */
export function writeGeometries(tree: SrdTree, changes: ReadonlyMap<string, Geometry>): SrdTree {
  return patchItems(tree, changes.keys(), (item) => writeGeometry(item, changes.get(item.key)!))
}

/** Por que o controle não pode ser duplicado, ou `null`. */
export function duplicationProblem(item: SrdItem): string | null {
  if (!DUPLICABLE_KEYWORDS.includes(item.keyword.toLowerCase())) {
    return item.keyword.toLowerCase() === 'column'
      ? 'Column não é duplicada: duas colunas visuais para o mesmo campo não têm regra comprovada no PowerBuilder (DP-09)'
      : `${item.keyword} não é duplicado nesta etapa`
  }
  if (attrRaw(item, 'band') === null) return `${item.keyword} sem banda`
  if (readGeometry(item) === null) return `${item.keyword} sem posição em inteiros literais`
  return null
}

/**
 * Duplica os controles, cada cópia logo depois do original, deslocada de (dx, dy) unidades
 * nativas, com identidade (`mint`) e nome novos. Recusa tudo se algum não puder ser duplicado.
 */
export function duplicateControls(tree: SrdTree, keys: readonly string[], mint: () => string, dx: number, dy: number): SrdTree {
  const wanted = new Set(keys)
  const sources = tree.items.filter((item) => wanted.has(item.key))
  if (sources.length !== wanted.size) throw new StructureError('elemento inexistente no documento')
  const taken = usedNames(tree)
  let next = tree
  for (const source of sources) {
    const problem = duplicationProblem(source)
    if (problem) throw new StructureError(problem)
    const copy = writeGeometry(cloneControl(tree, source, mint(), taken), translate(readGeometry(source)!, dx, dy))
    next = insertItems(next, source.key, [copy])
  }
  return next
}

export interface NewControl {
  /** Instrução do próprio arquivo usada como modelo (mesmo tipo). */
  readonly templateKey: string
  /** Banda de destino, como em `band=`. */
  readonly band: string
  readonly geometry: Geometry
  /** Texto inicial, para tipos com `text` (Text, Button, GroupBox). */
  readonly text: string | null
  /** Compute: expressão informada pelo usuário, gravada como texto e nunca avaliada. */
  readonly expression?: string | null
  /** Column: posição do campo em `table(...)` (valor de `id=`), começando em 1. */
  readonly fieldIndex?: number | null
}

/** Definições de coluna de `table(...)`, na ordem do arquivo, divididas pelo próprio parser. */
export function tableColumnsOf(tree: SrdTree): { readonly name: string | null }[] {
  const table = tree.items.find((item) => item.keyword.toLowerCase() === 'table')
  if (!table || table.body.kind !== 'attrs') return []
  return table.body.attrs
    .filter((attr) => attr.name.toLowerCase() === 'column')
    .map((attr) => {
      try {
        const parsed = parse(`column${attr.raw}`)
        const item = parsed.items.length === 1 && parsed.tail === '' ? parsed.items[0] : null
        return { name: item && item.lead === '' ? nameOf(item) : null }
      } catch {
        return { name: null }
      }
    })
}

/** Valor inteiro de `id=` de uma Column; `null` quando falta ou não é inteiro literal. */
export function columnIdOf(item: SrdItem): number | null {
  const raw = attrRaw(item, 'id')
  return raw !== null && isIntegerRaw(raw) ? Number.parseInt(decodeInteger(raw), 10) : null
}

/**
 * Por que não se pode criar uma Column para o campo `fieldIndex`, ou `null`. Regras: o campo
 * existe e tem nome; nenhuma Column do documento já o representa (um segundo objeto para o mesmo
 * campo depende de DP-09); o nome do campo não está em uso por outro objeto (RN-06).
 */
export function columnCreationProblem(tree: SrdTree, fieldIndex: number): string | null {
  const field = tableColumnsOf(tree)[fieldIndex - 1]
  if (!field) return 'campo inexistente em table(...)'
  if (!field.name || !IDENTIFIER.test(field.name)) return 'o campo não tem nome legível em table(...)'
  if (tree.items.some((item) => item.keyword.toLowerCase() === 'column' && columnIdOf(item) === fieldIndex)) {
    return 'o campo já tem um objeto visual; um segundo objeto para o mesmo campo não tem regra comprovada no PowerBuilder (DP-09)'
  }
  if (usedNames(tree).has(field.name.toLowerCase())) return `o nome ${field.name} já é usado por outro objeto (RN-06)`
  return null
}

/**
 * Cria um controle a partir de um modelo do próprio arquivo: mesmos atributos, como o
 * PowerBuilder os gravou, com identidade, nome, banda, posição e, conforme o tipo, texto,
 * expressão ou campo novos. Entra depois do último controle do arquivo, por cima dos demais.
 *
 * - Column: `id` do campo e `name` igual ao do campo (como o PowerBuilder grava); nunca altera
 *   `table(...)`.
 * - Compute: a expressão do modelo é sempre substituída pela informada; vazia é recusada.
 */
export function createControl(tree: SrdTree, spec: NewControl, key: string): SrdTree {
  const template = tree.items.find((item) => item.key === spec.templateKey)
  if (!template) throw new StructureError('modelo inexistente no documento')
  if (readGeometry(template)?.kind !== spec.geometry.kind) throw new StructureError('geometria incompatível com o modelo')
  const keyword = template.keyword.toLowerCase()
  let item = cloneControl(tree, template, key, usedNames(tree), ADDABLE_KEYWORDS)
  const bandRaw = attrRaw(item, 'band')!
  item = writeAttr(item, 'band', bandRaw.startsWith('"') ? `"${spec.band}"` : spec.band)
  item = writeGeometry(item, spec.geometry)

  if (keyword === 'column') {
    const fieldIndex = spec.fieldIndex ?? null
    if (fieldIndex === null) throw new StructureError('Column precisa de um campo de table(...)')
    const problem = columnCreationProblem(tree, fieldIndex)
    if (problem) throw new StructureError(problem)
    const fieldName = tableColumnsOf(tree)[fieldIndex - 1].name!
    const idRaw = attrRaw(item, 'id')
    const nameRaw = attrRaw(item, 'name')
    if (idRaw === null || nameRaw === null) throw new StructureError('o modelo de Column não tem id e name')
    const encoded = encodeInteger(String(fieldIndex), idRaw)
    if (!encoded.ok) throw new StructureError(`id: ${encoded.error}`)
    item = writeAttr(item, 'id', encoded.raw)
    item = writeAttr(item, 'name', nameRaw.startsWith('"') ? `"${fieldName}"` : fieldName)
  } else if (spec.fieldIndex != null) {
    throw new StructureError('só Column é ligada a um campo')
  }

  if (keyword === 'compute') {
    const expression = spec.expression ?? ''
    if (expression.trim() === '') throw new StructureError('informe a expressão do Compute')
    const expressionRaw = attrRaw(item, 'expression')
    if (expressionRaw === null) throw new StructureError('o modelo de Compute não tem expression')
    const encoded = encodeText(expression, expressionRaw.startsWith('"') ? expressionRaw : '""')
    if (!encoded.ok) throw new StructureError(`expression: ${encoded.error}`)
    item = writeAttr(item, 'expression', encoded.raw)
  } else if (spec.expression != null) {
    throw new StructureError('só Compute recebe expressão')
  }

  const textRaw = attrRaw(item, 'text')
  if (spec.text !== null && textRaw !== null) {
    const encoded = encodeText(spec.text, textRaw.startsWith('"') ? textRaw : '""')
    if (!encoded.ok) throw new StructureError(`text: ${encoded.error}`)
    item = writeAttr(item, 'text', encoded.raw)
  }
  const after = lastControlKey(tree)
  if (!after) throw new StructureError('o documento não tem controles: posição de inserção desconhecida')
  return insertItems(tree, after, [item])
}

// ── Comparação para a exportação ─────────────────────────────────────────────

export interface AddedAttr {
  readonly itemKey: string
  readonly keyword: string
  readonly name: string
  readonly raw: string
}

export interface ItemChange {
  readonly itemKey: string
  readonly keyword: string
  readonly name: string | null
}

export interface StructureReport {
  /** Valores trocados em atributos que já existiam. */
  readonly values: readonly AttrDiff[]
  /** Atributos acrescentados a instruções que já existiam. */
  readonly addedAttrs: readonly AddedAttr[]
  readonly removedItems: readonly ItemChange[]
  readonly addedItems: readonly ItemChange[]
}

export type StructureComparison = { readonly ok: true; readonly report: StructureReport } | { readonly ok: false; readonly reason: string }

export function changeCount(report: StructureReport): number {
  return report.values.length + report.addedAttrs.length + report.removedItems.length + report.addedItems.length
}

/**
 * Compara a árvore de trabalho com a original, pela identidade das instruções. Aceita só:
 * valores trocados; atributos do catálogo acrescentados ao fim de instruções existentes, sem
 * duplicar nome; controles removidos; controles acrescentados (com nome único). Recusa
 * qualquer outra diferença, inclusive mudança na ordem das instruções existentes.
 */
export function compareTrees(original: SrdTree, working: SrdTree): StructureComparison {
  if (original.tail !== working.tail) return fail('texto depois da última instrução diferente')
  const positions = new Map(original.items.map((item, index) => [item.key, index]))
  const offsets = treeOffsets(original)
  const values: AttrDiff[] = []
  const addedAttrs: AddedAttr[] = []
  const addedItems: ItemChange[] = []
  const kept = new Set<string>()
  let previous = -1

  for (const item of working.items) {
    const index = positions.get(item.key)
    if (index === undefined) {
      const problem = additionProblem(item)
      if (problem) return fail(problem)
      addedItems.push({ itemKey: item.key, keyword: item.keyword, name: nameOf(item) })
      continue
    }
    if (index <= previous || kept.has(item.key)) return fail('a ordem das instruções mudou')
    previous = index
    kept.add(item.key)
    const before = original.items[index]
    const problem = itemDifference(before, item)
    if (problem) return fail(`instrução ${index + 1} (${before.keyword}): ${problem}`)
    if (before.body.kind !== 'attrs' || item.body.kind !== 'attrs') continue
    const now = item.body.attrs
    before.body.attrs.forEach((attr, attrIndex) => {
      if (attr.raw === now[attrIndex].raw) return
      values.push({
        ref: { itemKey: item.key, attrIndex },
        keyword: item.keyword,
        name: attr.name,
        before: attr.raw,
        after: now[attrIndex].raw,
        valueStart: offsets[index].attrs[attrIndex].valueStart,
      })
    })
    for (const attr of now.slice(before.body.attrs.length)) {
      addedAttrs.push({ itemKey: item.key, keyword: item.keyword, name: attr.name, raw: attr.raw })
    }
  }

  const removedItems: ItemChange[] = []
  const removed: SrdItem[] = []
  for (const item of original.items) {
    if (kept.has(item.key)) continue
    const problem = removalProblem(item)
    if (problem) return fail(problem)
    removedItems.push({ itemKey: item.key, keyword: item.keyword, name: nameOf(item) })
    removed.push(item)
  }

  // Etapa 6: nenhuma referência conhecida pode ficar apontando para um elemento removido.
  const broken = brokenReference(working, removed)
  if (broken) return fail(broken)

  // Column nova: aponta para um campo existente, com o nome dele, e é o único objeto visual do campo.
  const columns = tableColumnsOf(original)
  for (const added of addedItems) {
    if (added.keyword.toLowerCase() !== 'column') continue
    const item = working.items.find((candidate) => candidate.key === added.itemKey)!
    const id = columnIdOf(item)
    const field = id === null ? undefined : columns[id - 1]
    if (!field || !field.name) return fail('Column nova sem campo existente em table(...)')
    if (added.name?.toLowerCase() !== field.name.toLowerCase()) return fail('Column nova com nome diferente do campo')
    const sameField = working.items.filter((candidate) => candidate.keyword.toLowerCase() === 'column' && columnIdOf(candidate) === id)
    if (sameField.length > 1) return fail('mais de um objeto visual para o mesmo campo (DP-09)')
  }

  // RN-06: cada controle novo tem nome único no documento.
  const counts = new Map<string, number>()
  for (const item of working.items) {
    const name = nameOf(item)?.toLowerCase()
    if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  for (const added of addedItems) {
    if (added.name && (counts.get(added.name.toLowerCase()) ?? 0) > 1) return fail(`nome repetido em controle novo (${added.keyword})`)
  }

  return { ok: true, report: { values, addedAttrs, removedItems, addedItems } }
}

function itemDifference(a: SrdItem, b: SrdItem): string | null {
  if (a.lead !== b.lead) return 'espaço antes da instrução diferente'
  if (a.keyword !== b.keyword) return 'palavra-chave diferente'
  if (a.body.kind !== b.body.kind) return 'forma do conteúdo diferente'
  if (a.body.kind === 'raw') return a.body.text === (b.body as { text: string }).text ? null : 'conteúdo bruto diferente'
  const other = b.body as Extract<SrdItem['body'], { kind: 'attrs' }>
  if (a.body.open !== other.open || a.body.close !== other.close) return 'parênteses ou espaços diferentes'
  if (other.attrs.length < a.body.attrs.length) return 'atributo removido'
  for (let i = 0; i < a.body.attrs.length; i++) {
    const x = a.body.attrs[i]
    const y = other.attrs[i]
    if (x.lead !== y.lead || x.name !== y.name || x.separator !== y.separator) return `atributo ${i + 1} com nome ou espaços diferentes`
  }
  const names = new Set(a.body.attrs.map((attr) => attr.name.toLowerCase()))
  for (const attr of other.attrs.slice(a.body.attrs.length)) {
    const lower = attr.name.toLowerCase()
    if (names.has(lower)) return `atributo ${attr.name} duplicado`
    names.add(lower)
    if (!isInsertable(a.keyword, attr.name)) return `atributo ${attr.name} acrescentado fora do catálogo de inclusão`
    if (!/^[ \t]+$/.test(attr.lead) || !/^[ \t]*=[ \t]*$/.test(attr.separator)) return `atributo ${attr.name} acrescentado com espaços inválidos`
    if (!checkRaw(attr.name, attr.raw).ok) return `valor de ${attr.name} recusado pelo parser`
  }
  return null
}

function additionProblem(item: SrdItem): string | null {
  if (!ADDABLE_KEYWORDS.includes(item.keyword.toLowerCase())) return `instrução ${item.keyword} acrescentada sem suporte`
  if (item.body.kind !== 'attrs') return 'instrução acrescentada sem atributos'
  if (!/^\s*$/.test(item.lead) || !/[\r\n]/.test(item.lead)) return 'instrução acrescentada sem quebra de linha antes'
  if (attrRaw(item, 'band') === null) return 'instrução acrescentada sem banda'
  return null
}

function fail(reason: string): StructureComparison {
  return { ok: false, reason }
}

/**
 * Texto esperado na exportação, montado a partir do **texto original**: cada instrução mantida é
 * o seu trecho original, com os valores trocados no lugar e os atributos novos antes do
 * fecha-parênteses; instruções removidas somem com o espaço que as antecedia; instruções novas
 * entram na posição em que estão na árvore. O texto não tocado vem do original, não de `print`.
 */
export function expectedText(originalText: string, original: SrdTree, working: SrdTree, report: StructureReport): string {
  const positions = new Map(original.items.map((item, index) => [item.key, index]))
  const offsets = treeOffsets(original)
  const valuesByItem = new Map<string, AttrDiff[]>()
  for (const diff of report.values) {
    const list = valuesByItem.get(diff.ref.itemKey) ?? []
    list.push(diff)
    valuesByItem.set(diff.ref.itemKey, list)
  }

  let out = ''
  for (const item of working.items) {
    const index = positions.get(item.key)
    if (index === undefined) {
      out += print({ items: [item], tail: '' })
      continue
    }
    const before = original.items[index]
    const at = offsets[index]
    const start = at.start - before.lead.length
    const closeStart = before.body.kind === 'attrs' ? at.end - before.body.close.length : at.end
    let cursor = start
    for (const diff of [...(valuesByItem.get(item.key) ?? [])].sort((a, b) => a.valueStart - b.valueStart)) {
      if (originalText.slice(diff.valueStart, diff.valueStart + diff.before.length) !== diff.before) {
        throw new StructureError(`posição do valor de ${diff.name} não confere com o texto original`)
      }
      out += originalText.slice(cursor, diff.valueStart) + diff.after
      cursor = diff.valueStart + diff.before.length
    }
    out += originalText.slice(cursor, closeStart)
    if (before.body.kind === 'attrs' && item.body.kind === 'attrs') {
      for (const attr of item.body.attrs.slice(before.body.attrs.length)) out += attr.lead + attr.name + attr.separator + attr.raw
    }
    out += originalText.slice(closeStart, at.end)
  }
  return out + originalText.slice(originalText.length - original.tail.length)
}
