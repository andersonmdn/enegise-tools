import type { SrdItem, SrdTree } from '@/features/datawindow-editor/syntax'
import { hasHexMarker } from '../model/values'
import { decodeConditional, decodeText, isFaithfulText } from './codecs'
import { tableColumnsOf } from './table'

/**
 * Referências conhecidas entre elementos (experimental, etapa 6).
 *
 * Não é um interpretador de expressões do PowerBuilder: um analisador léxico divide o texto em
 * textos entre aspas, identificadores, números e símbolos, e procura o **identificador** com o
 * nome do elemento. Nada é avaliado. O que não pode ser dividido com segurança é contado como
 * "não verificado", e quem decide uma operação estrutural trata isso de forma conservadora.
 *
 * Fontes analisadas:
 * - `expression` de Compute;
 * - a parte de expressão (depois de `~t`) de qualquer valor entre aspas;
 * - `by=(...)` de `group`, lista de nomes de colunas entre aspas.
 *
 * Fora da análise: `table(...)` (SQL e definições, RN-07) e scripts do aplicativo, que não estão
 * no SRD.
 */

export type Token =
  | { readonly kind: 'ident'; readonly text: string }
  | { readonly kind: 'string'; readonly text: string }
  | { readonly kind: 'number'; readonly text: string }
  | { readonly kind: 'symbol'; readonly text: string }

const isIdentStart = (char: string) => /[A-Za-z_]/.test(char)
const isIdentPart = (char: string) => /[A-Za-z0-9_$#%]/.test(char)
const isDigit = (char: string) => char >= '0' && char <= '9'

/**
 * Divide uma expressão em tokens. Textos entre aspas simples ou duplas aceitam `~` como escape do
 * caractere seguinte. Devolve `null` se um texto não fecha: a expressão não é verificável.
 */
export function tokenize(expression: string): Token[] | null {
  const tokens: Token[] = []
  let index = 0
  while (index < expression.length) {
    const char = expression[index]
    if (/\s/.test(char)) {
      index++
    } else if (char === '"' || char === "'") {
      let text = ''
      let closed = false
      index++
      while (index < expression.length) {
        const current = expression[index]
        if (current === '~' && index + 1 < expression.length) {
          text += expression[index + 1]
          index += 2
          continue
        }
        if (current === char) {
          closed = true
          index++
          break
        }
        text += current
        index++
      }
      if (!closed) return null
      tokens.push({ kind: 'string', text })
    } else if (isIdentStart(char)) {
      const start = index
      while (index < expression.length && isIdentPart(expression[index])) index++
      tokens.push({ kind: 'ident', text: expression.slice(start, index) })
    } else if (isDigit(char)) {
      const start = index
      while (index < expression.length && (isDigit(expression[index]) || expression[index] === '.')) index++
      tokens.push({ kind: 'number', text: expression.slice(start, index) })
    } else {
      tokens.push({ kind: 'symbol', text: char })
      index++
    }
  }
  return tokens
}

/** Palavras (sequências de caracteres de identificador) de um texto livre. */
function words(text: string): string[] {
  const out: string[] = []
  let current = ''
  for (const char of text) {
    if (current === '' ? isIdentStart(char) : isIdentPart(char)) current += char
    else {
      if (current) out.push(current)
      current = isIdentStart(char) ? char : ''
    }
  }
  if (current) out.push(current)
  return out
}

/**
 * Como a expressão cita o nome:
 * - `value`: identificador solto (valor da coluna ou do Compute);
 * - `property`: `nome.propriedade`, referência ao objeto visual;
 * - `text`: o nome aparece dentro de um texto entre aspas (por exemplo, em Describe): incerto;
 * - `list`: nome de coluna numa lista (`group by`).
 */
export type ReferenceKind = 'value' | 'property' | 'text' | 'list'

export const REFERENCE_LABELS: Record<ReferenceKind, string> = {
  value: 'cita o valor pelo nome',
  property: 'cita uma propriedade do objeto (nome.propriedade)',
  text: 'cita o nome dentro de um texto da expressão (não verificável)',
  list: 'cita o nome na lista de agrupamento',
}

/** Ocorrências do nome numa expressão já dividida em tokens. */
export function referencesIn(tokens: readonly Token[], name: string): ReferenceKind[] {
  const wanted = name.toLowerCase()
  const found: ReferenceKind[] = []
  tokens.forEach((token, index) => {
    if (token.kind === 'string') {
      if (words(token.text).some((word) => word.toLowerCase() === wanted)) found.push('text')
      return
    }
    if (token.kind !== 'ident' || token.text.toLowerCase() !== wanted) return
    const previous = tokens[index - 1]
    const next = tokens[index + 1]
    // `outro.nome`: é a propriedade de outro objeto, não este elemento.
    if (previous?.kind === 'symbol' && previous.text === '.') return
    // `nome(`: chamada de função com o mesmo nome.
    if (next?.kind === 'symbol' && next.text === '(') return
    if (next?.kind === 'symbol' && next.text === '.' && tokens[index + 2]?.kind === 'ident') found.push('property')
    else found.push('value')
  })
  return found
}

export interface ExpressionSource {
  readonly itemKey: string
  readonly keyword: string
  readonly ownerName: string | null
  readonly attr: string
  /** Tokens da expressão; `null` = não verificável. */
  readonly tokens: Token[] | null
  /** Lista de nomes (`group by`): só textos entre aspas contam. */
  readonly list: boolean
}

function unquoteName(raw: string | null): string | null {
  if (raw === null) return null
  return raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"') ? raw.slice(1, -1) : raw
}

/** Expressões conhecidas do documento, fora de `table(...)`. */
export function expressionSources(tree: SrdTree): ExpressionSource[] {
  const sources: ExpressionSource[] = []
  for (const item of tree.items) {
    if (item.body.kind !== 'attrs') continue
    const lower = item.keyword.toLowerCase()
    if (lower === 'table') continue
    const ownerName = unquoteName(item.body.attrs.find((attr) => attr.name.toLowerCase() === 'name')?.raw ?? null)
    const add = (attr: string, tokens: Token[] | null, list = false) =>
      sources.push({ itemKey: item.key, keyword: item.keyword, ownerName, attr, tokens, list })
    for (const attr of item.body.attrs) {
      const name = attr.name.toLowerCase()
      if (hasHexMarker(attr.raw) && (name === 'expression' || attr.raw.includes('~t'))) {
        add(attr.name, null)
        continue
      }
      if (lower === 'group' && name === 'by') {
        add(attr.name, tokenize(attr.raw), true)
      } else if (lower === 'compute' && name === 'expression') {
        add(attr.name, isFaithfulText(attr.raw) ? tokenize(decodeText(attr.raw)) : null)
      } else if (attr.raw.startsWith('"') && attr.raw.includes('~t')) {
        const parts = decodeConditional(attr.raw)
        add(attr.name, parts ? tokenize(parts.expression) : null)
      }
    }
  }
  return sources
}

export interface KnownReference {
  readonly itemKey: string
  readonly keyword: string
  readonly ownerName: string | null
  readonly attr: string
  readonly kind: ReferenceKind
}

export interface UnverifiedSource {
  readonly itemKey: string
  readonly keyword: string
  readonly attr: string
}

export interface ReferenceScan {
  readonly references: readonly KnownReference[]
  /** Expressões que não puderam ser divididas: podem citar o nome sem que se saiba. */
  readonly unverified: readonly UnverifiedSource[]
}

/** Onde `name` é citado, fora das instruções em `exclude`. */
export function scanReferences(tree: SrdTree, name: string, exclude: ReadonlySet<string> = new Set()): ReferenceScan {
  const references: KnownReference[] = []
  const unverified: UnverifiedSource[] = []
  for (const source of expressionSources(tree)) {
    if (exclude.has(source.itemKey)) continue
    if (source.tokens === null) {
      unverified.push({ itemKey: source.itemKey, keyword: source.keyword, attr: source.attr })
      continue
    }
    const kinds = source.list
      ? source.tokens.some((token) => token.kind === 'string' && token.text.toLowerCase() === name.toLowerCase())
        ? (['list'] as const)
        : []
      : referencesIn(source.tokens, name)
    for (const kind of new Set(kinds)) {
      references.push({ itemKey: source.itemKey, keyword: source.keyword, ownerName: source.ownerName, attr: source.attr, kind })
    }
  }
  return { references, unverified }
}

/**
 * Referências que deixariam de funcionar se a instrução fosse removida:
 * - Column com o nome do campo: a definição continua em `table(...)`, então citar o **valor**
 *   pelo nome continua válido; propriedade do objeto e nome em texto, não;
 * - Column com nome próprio (`<campo>_N`, etapa 7): o nome é só do objeto visual, então qualquer
 *   citação depende dele (conservador);
 * - Compute: qualquer citação depende dele;
 * - demais controles: qualquer citação é tratada como dependência (conservador).
 */
export function isBreaking(removedKeyword: string, kind: ReferenceKind, nameIsDataField = true): boolean {
  const lower = removedKeyword.toLowerCase()
  if (lower === 'column' && nameIsDataField) return kind === 'property' || kind === 'text'
  return true
}

/** Nomes dos campos de `table(...)`, em minúsculas. */
function dataFieldNames(tree: SrdTree): Set<string> {
  return new Set(tableColumnsOf(tree).flatMap((field) => (field.name ? [field.name.toLowerCase()] : [])))
}

function nameOfItem(item: SrdItem): string | null {
  if (item.body.kind !== 'attrs') return null
  return unquoteName(item.body.attrs.find((attr) => attr.name.toLowerCase() === 'name')?.raw ?? null)
}

function describeOwner(reference: { keyword: string; ownerName: string | null; attr: string }): string {
  return `${reference.keyword}${reference.ownerName ? ` ${reference.ownerName}` : ''} (${reference.attr})`
}

export interface RemovalImpact {
  /** Motivo para recusar a remoção; `null` = pode remover. */
  readonly blocked: string | null
  /** Avisos que pedem confirmação; a remoção é possível. */
  readonly warnings: readonly string[]
}

/**
 * Efeito de remover as instruções `keys` sobre as referências conhecidas do documento.
 * Referências vindas de instruções removidas junto não contam. Mensagens citam só palavras-chave,
 * nomes de objetos e de atributos; nunca o texto das expressões.
 */
export function removalImpact(tree: SrdTree, keys: Iterable<string>): RemovalImpact {
  const removed = new Set(keys)
  const warnings: string[] = []
  const fields = dataFieldNames(tree)
  let unverified = 0
  for (const item of tree.items) {
    if (!removed.has(item.key)) continue
    const name = nameOfItem(item)
    if (!name) continue
    const scan = scanReferences(tree, name, removed)
    unverified = Math.max(unverified, scan.unverified.length)
    const isField = fields.has(name.toLowerCase())
    const breaking = scan.references.filter((reference) => isBreaking(item.keyword, reference.kind, isField))
    if (breaking.length > 0) {
      const first = breaking[0]
      const more = breaking.length > 1 ? ` e em mais ${breaking.length - 1}` : ''
      return {
        blocked: `${item.keyword} ${name} é citado por ${describeOwner(first)}${more}: ${REFERENCE_LABELS[first.kind]}. Remover quebraria a referência`,
        warnings: [],
      }
    }
    const kept = scan.references.filter((reference) => !isBreaking(item.keyword, reference.kind, isField))
    if (kept.length > 0) {
      warnings.push(
        `${kept.length === 1 ? 'Uma expressão cita' : `${kept.length} expressões citam`} o dado ${name} (por exemplo, ${describeOwner(kept[0])}); a definição continua em table(...), então a referência continua válida`,
      )
    }
  }
  if (unverified > 0) {
    warnings.push(
      `${unverified === 1 ? 'Uma expressão não pôde ser analisada' : `${unverified} expressões não puderam ser analisadas`} (texto entre aspas sem fechar ou $$HEX$$): a ausência de referências não foi verificada integralmente`,
    )
  }
  return { blocked: null, warnings }
}

/**
 * Conferência da exportação: alguma referência que quebra ainda cita um elemento removido?
 * Usa a árvore de trabalho, onde as instruções removidas já não existem.
 */
export function brokenReference(working: SrdTree, removed: readonly SrdItem[]): string | null {
  const fields = dataFieldNames(working)
  for (const item of removed) {
    const name = nameOfItem(item)
    if (!name) continue
    // Outro objeto com o mesmo nome continua no documento: a referência é dele.
    if (working.items.some((other) => nameOfItem(other)?.toLowerCase() === name.toLowerCase())) continue
    const breaking = scanReferences(working, name).references.find((reference) => isBreaking(item.keyword, reference.kind, fields.has(name.toLowerCase())))
    if (breaking) return `${item.keyword} ${name} foi removido, mas é citado por ${describeOwner(breaking)}`
  }
  return null
}

export interface OutgoingReference {
  /** Nome citado, como está no documento. */
  readonly name: string
  /** Elemento do documento com esse nome; `null` = campo de `table(...)` sem objeto com o mesmo nome. */
  readonly itemKey: string | null
  readonly keyword: string
  readonly kinds: readonly ReferenceKind[]
}

export interface OutgoingScan {
  readonly references: readonly OutgoingReference[]
  /** Atributos do elemento cuja expressão não pôde ser analisada. */
  readonly unverified: readonly string[]
}

/**
 * O que as expressões do elemento citam (etapa 7): outros controles com nome e campos de
 * `table(...)`, pelo mesmo léxico. Nomes que não são de nenhum objeto (funções, palavras da
 * linguagem) não aparecem. Nada é avaliado.
 */
export function outgoingReferences(tree: SrdTree, itemKey: string): OutgoingScan {
  const own = expressionSources(tree).filter((source) => source.itemKey === itemKey)
  const unverified = own.filter((source) => source.tokens === null).map((source) => source.attr)
  const targets = new Map<string, { name: string; itemKey: string | null; keyword: string }>()
  for (const field of tableColumnsOf(tree)) if (field.name) targets.set(field.name.toLowerCase(), { name: field.name, itemKey: null, keyword: 'campo' })
  for (const item of tree.items) {
    const name = nameOfItem(item)
    if (name && item.key !== itemKey && item.keyword.toLowerCase() !== 'table') targets.set(name.toLowerCase(), { name, itemKey: item.key, keyword: item.keyword })
  }
  const references: OutgoingReference[] = []
  for (const target of targets.values()) {
    const kinds = new Set<ReferenceKind>()
    for (const source of own) {
      if (source.tokens === null) continue
      const found = source.list
        ? source.tokens.some((token) => token.kind === 'string' && token.text.toLowerCase() === target.name.toLowerCase())
          ? (['list'] as const)
          : []
        : referencesIn(source.tokens, target.name)
      for (const kind of found) kinds.add(kind)
    }
    if (kinds.size > 0) references.push({ ...target, kinds: [...kinds] })
  }
  return { references, unverified }
}
