import type { SrdAttr, SrdItem, SrdTree } from '@/features/datawindow-editor/syntax'
import { treeOffsets } from '../model/source'

/**
 * Edição localizada sobre a árvore fiel do parser (experimental, laboratório).
 *
 * A única operação é trocar o valor (`raw`) de um atributo que já existe. Espaços, nomes,
 * separadores, ordem, instruções e o resto do texto ficam como estão: como `print` só concatena
 * os campos, o texto impresso difere do original exatamente nos valores trocados.
 *
 * Nada aqui acrescenta, remove ou reordena instruções ou atributos.
 */

/** Atributo pela identidade da instrução (`SrdItem.key`) e pela posição em `attrs`. */
export interface AttrRef {
  readonly itemKey: string
  readonly attrIndex: number
}

export interface AttrEdit {
  readonly ref: AttrRef
  /** Nome do atributo, conferido antes de aplicar. */
  readonly name: string
  readonly before: string
  readonly after: string
}

/** Uma operação do histórico: uma ou mais trocas aplicadas juntas (ex.: mover = x e y). */
export interface Change {
  readonly id: number
  readonly label: string
  readonly edits: readonly AttrEdit[]
}

/** A árvore não está no estado esperado pela troca: defeito do laboratório, nunca ignorado. */
export class EditConflictError extends Error {
  constructor(reason: string) {
    super(`Edição recusada: ${reason}`)
    this.name = 'EditConflictError'
  }
}

/**
 * Aplica as trocas (`after`) ou as desfaz (`before`). Devolve uma nova árvore; as instruções
 * não tocadas são as mesmas referências. Lança `EditConflictError` se o valor atual não for o
 * esperado.
 */
export function applyEdits(tree: SrdTree, edits: readonly AttrEdit[], side: 'after' | 'before'): SrdTree {
  if (edits.length === 0) return tree
  const items = [...tree.items]
  const positions = new Map(items.map((item, index) => [item.key, index]))
  const ordered = side === 'after' ? edits : [...edits].reverse()
  for (const edit of ordered) {
    const position = positions.get(edit.ref.itemKey)
    if (position === undefined) throw new EditConflictError('instrução inexistente')
    const item = items[position]
    if (item.body.kind !== 'attrs') throw new EditConflictError('instrução sem atributos')
    const attr = item.body.attrs[edit.ref.attrIndex]
    if (!attr || attr.name !== edit.name) throw new EditConflictError(`atributo ${edit.name} não encontrado`)
    const expected = side === 'after' ? edit.before : edit.after
    if (attr.raw !== expected) throw new EditConflictError(`valor atual de ${edit.name} diferente do esperado`)
    const attrs = [...item.body.attrs]
    attrs[edit.ref.attrIndex] = { ...attr, raw: side === 'after' ? edit.after : edit.before }
    items[position] = { ...item, body: { ...item.body, attrs } }
  }
  return { items, tail: tree.tail }
}

export function findAttrRaw(tree: SrdTree, ref: AttrRef): SrdAttr | null {
  const item = tree.items.find((candidate) => candidate.key === ref.itemKey)
  if (!item || item.body.kind !== 'attrs') return null
  return item.body.attrs[ref.attrIndex] ?? null
}

/** Valor que mudou entre duas árvores de mesma estrutura. */
export interface AttrDiff {
  readonly ref: AttrRef
  readonly keyword: string
  readonly name: string
  readonly before: string
  readonly after: string
  /** Deslocamento do valor no texto da árvore de origem (`print(original)`). */
  readonly valueStart: number
}

export type TreeDiff =
  | { readonly ok: true; readonly diffs: readonly AttrDiff[] }
  | { readonly ok: false; readonly reason: string }

/**
 * Compara duas árvores. Só aceita diferenças nos valores de atributos: qualquer outra (número de
 * instruções, palavra-chave, espaços, nomes, separadores, conteúdo bruto) é recusada com motivo.
 * As instruções são pareadas pela posição; as identidades vêm da árvore de origem.
 */
export function diffTrees(original: SrdTree, working: SrdTree): TreeDiff {
  if (original.items.length !== working.items.length) return fail('número de instruções diferente')
  if (original.tail !== working.tail) return fail('texto depois da última instrução diferente')
  const offsets = treeOffsets(original)
  const diffs: AttrDiff[] = []
  for (let index = 0; index < original.items.length; index++) {
    const a = original.items[index]
    const b = working.items[index]
    const problem = structuralDifference(a, b)
    if (problem) return fail(`instrução ${index + 1} (${a.keyword}): ${problem}`)
    if (a.body.kind !== 'attrs' || b.body.kind !== 'attrs') continue
    a.body.attrs.forEach((attr, attrIndex) => {
      const other = (b.body as { attrs: readonly SrdAttr[] }).attrs[attrIndex]
      if (attr.raw === other.raw) return
      diffs.push({
        ref: { itemKey: a.key, attrIndex },
        keyword: a.keyword,
        name: attr.name,
        before: attr.raw,
        after: other.raw,
        valueStart: offsets[index].attrs[attrIndex].valueStart,
      })
    })
  }
  return { ok: true, diffs }
}

function structuralDifference(a: SrdItem, b: SrdItem): string | null {
  if (a.lead !== b.lead) return 'espaço antes da instrução diferente'
  if (a.keyword !== b.keyword) return 'palavra-chave diferente'
  if (a.body.kind !== b.body.kind) return 'forma do conteúdo diferente'
  if (a.body.kind === 'raw') return a.body.text === (b.body as { text: string }).text ? null : 'conteúdo bruto diferente'
  const other = b.body as Extract<SrdItem['body'], { kind: 'attrs' }>
  if (a.body.open !== other.open || a.body.close !== other.close) return 'parênteses ou espaços diferentes'
  if (a.body.attrs.length !== other.attrs.length) return 'número de atributos diferente'
  for (let i = 0; i < a.body.attrs.length; i++) {
    const x = a.body.attrs[i]
    const y = other.attrs[i]
    if (x.lead !== y.lead || x.name !== y.name || x.separator !== y.separator) return `atributo ${i + 1} com nome ou espaços diferentes`
  }
  return null
}

/**
 * Texto esperado: o texto original com cada valor trocado no seu lugar, e nada mais. Feito
 * diretamente sobre o texto, sem a árvore editada, serve de conferência independente de `print`.
 */
export function replaceValues(originalText: string, diffs: readonly AttrDiff[]): string {
  const sorted = [...diffs].sort((a, b) => a.valueStart - b.valueStart)
  let out = ''
  let cursor = 0
  for (const diff of sorted) {
    const end = diff.valueStart + diff.before.length
    if (diff.valueStart < cursor || originalText.slice(diff.valueStart, end) !== diff.before) {
      throw new EditConflictError(`posição do valor de ${diff.name} não confere com o texto original`)
    }
    out += originalText.slice(cursor, diff.valueStart) + diff.after
    cursor = end
  }
  return out + originalText.slice(cursor)
}

function fail(reason: string): TreeDiff {
  return { ok: false, reason }
}
