import type { SrdBody, SrdItem, SrdTree } from '@/features/datawindow-editor/syntax'
import type { SourceSpan } from './types'

/**
 * Posições de origem no texto decodificado.
 *
 * O parser não guarda posições, mas a árvore é fiel: todo caractere do original está em
 * exatamente um campo, na ordem, e `print(parse(texto)) === texto`. Somar o comprimento dos
 * campos na ordem dá, portanto, o deslocamento exato de cada instrução e de cada atributo, sem
 * segundo parser e sem expressão regular sobre o SRD. O adaptador só informa posições quando o
 * texto da árvore é idêntico ao texto decodificado; caso contrário, nenhuma posição é informada.
 *
 * Deslocamentos e colunas contam unidades UTF-16 do texto decodificado, sem o BOM, como o
 * `SrdSyntaxError` do parser. Linhas contam CRLF, LF ou CR isolado como uma quebra.
 */

/** Início de cada linha, para converter deslocamento em linha e coluna. */
export class LineIndex {
  private readonly starts: number[] = [0]
  readonly text: string

  constructor(text: string) {
    this.text = text
    for (let i = 0; i < text.length; i++) {
      const char = text.charCodeAt(i)
      if (char === 10) this.starts.push(i + 1)
      else if (char === 13) {
        if (text.charCodeAt(i + 1) === 10) i++
        this.starts.push(i + 1)
      }
    }
  }

  get lineCount(): number {
    return this.starts.length
  }

  /** Linha (a partir de 1) do deslocamento. */
  lineOf(offset: number): number {
    let low = 0
    let high = this.starts.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (this.starts[middle] <= offset) low = middle
      else high = middle - 1
    }
    return low + 1
  }

  lineStart(line: number): number {
    return this.starts[line - 1]
  }

  /** Fim da linha, antes da quebra. */
  lineEnd(line: number): number {
    if (line >= this.starts.length) return this.text.length
    let end = this.starts[line]
    if (end > 0 && this.text.charCodeAt(end - 1) === 10) end--
    if (end > 0 && this.text.charCodeAt(end - 1) === 13) end--
    return end
  }

  span(start: number, end: number): SourceSpan {
    const line = this.lineOf(start)
    // O fim é exclusivo: a posição informada é a do último caractere do trecho.
    const last = Math.max(start, end - 1)
    const endLine = this.lineOf(last)
    return {
      start,
      end,
      line,
      column: start - this.lineStart(line) + 1,
      endLine,
      endColumn: last - this.lineStart(endLine) + 1,
    }
  }
}

/** Trechos de uma instrução: a instrução inteira e cada `nome=valor`, na ordem da árvore. */
export interface ItemOffsets {
  readonly start: number
  readonly end: number
  /** Um par por atributo; vazio quando o corpo é bruto. */
  readonly attrs: readonly { readonly start: number; readonly end: number; readonly valueStart: number }[]
}

/**
 * Deslocamentos de cada instrução no texto da árvore (`print(tree)`). Esse texto só é o texto
 * do arquivo quando os dois são idênticos: quem usa os deslocamentos como posição no arquivo
 * precisa conferir isso antes.
 */
export function treeOffsets(tree: SrdTree): ItemOffsets[] {
  let offset = 0
  return tree.items.map((item) => {
    offset += item.lead.length
    const offsets = itemOffsets(item, offset)
    offset = offsets.end
    return offsets
  })
}

/** Deslocamentos de uma instrução que começa (depois do `lead`) em `start`. */
export function itemOffsets(item: Pick<SrdItem, 'keyword' | 'body'>, start: number): ItemOffsets {
  let offset = start + item.keyword.length
  const attrs: { start: number; end: number; valueStart: number }[] = []
  const body: SrdBody = item.body
  if (body.kind === 'raw') return { start, end: offset + body.text.length, attrs }
  offset += body.open.length
  for (const attr of body.attrs) {
    offset += attr.lead.length
    const attrStart = offset
    const valueStart = attrStart + attr.name.length + attr.separator.length
    offset = valueStart + attr.raw.length
    attrs.push({ start: attrStart, end: offset, valueStart })
  }
  return { start, end: offset + body.close.length, attrs }
}

export type ExcerptKind = 'context' | 'element' | 'focus'

export interface ExcerptLine {
  readonly number: number
  readonly parts: readonly { readonly text: string; readonly kind: ExcerptKind }[]
}

export interface Excerpt {
  readonly lines: readonly ExcerptLine[]
  /** Há texto da instrução antes do primeiro caractere mostrado. */
  readonly cutBefore: boolean
  /** Há texto da instrução depois do último caractere mostrado. */
  readonly cutAfter: boolean
  /** Caracteres das linhas da instrução, e quantos foram mostrados. */
  readonly total: number
  readonly shown: number
}

/**
 * Linhas do texto que contêm o trecho, com o trecho marcado e, opcionalmente, um sub-trecho em
 * destaque (um atributo). Instruções muito longas, como `data(...)`, são mostradas em janela de
 * até `limit` caracteres em volta do destaque; o texto não é alterado, só cortado na tela.
 */
export function excerpt(index: LineIndex, span: SourceSpan, focus: SourceSpan | null, limit: number): Excerpt {
  const fullStart = index.lineStart(span.line)
  const fullEnd = index.lineEnd(span.endLine)
  const anchor = focus ?? span
  let start = fullStart
  let end = fullEnd
  if (fullEnd - fullStart > limit) {
    start = Math.max(fullStart, Math.min(anchor.start - Math.floor(limit / 4), fullEnd - limit))
    end = Math.min(fullEnd, start + limit)
  }

  const kindAt = (offset: number): ExcerptKind => {
    if (focus && offset >= focus.start && offset < focus.end) return 'focus'
    if (offset >= span.start && offset < span.end) return 'element'
    return 'context'
  }
  const boundaries = [start, end, span.start, span.end, ...(focus ? [focus.start, focus.end] : [])]
    .filter((value) => value > start && value < end)
    .sort((a, b) => a - b)

  const lines: { number: number; parts: { text: string; kind: ExcerptKind }[] }[] = []
  let line = { number: index.lineOf(start), parts: [] as { text: string; kind: ExcerptKind }[] }
  lines.push(line)
  let cursor = start
  for (const boundary of [...boundaries, end]) {
    if (boundary <= cursor) continue
    const kind = kindAt(cursor)
    const text = index.text.slice(cursor, boundary)
    // Divide nas quebras de linha, que não entram no texto mostrado.
    let piece = ''
    for (let i = 0; i < text.length; i++) {
      const char = text[i]
      if (char === '\n' || char === '\r') {
        if (char === '\r' && text[i + 1] === '\n') i++
        if (piece) line.parts.push({ text: piece, kind })
        piece = ''
        line = { number: line.number + 1, parts: [] }
        lines.push(line)
      } else piece += char
    }
    if (piece) line.parts.push({ text: piece, kind })
    cursor = boundary
  }

  return { lines, cutBefore: start > fullStart, cutAfter: end < fullEnd, total: fullEnd - fullStart, shown: end - start }
}
