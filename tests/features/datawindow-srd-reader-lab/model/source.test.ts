// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parse, print } from '@/features/datawindow-editor/syntax'
import { excerpt, LineIndex, treeOffsets } from '@/features/datawindow-srd-reader-lab/model/source'
import { LAB_SRD } from '../fixtures'

describe('LineIndex', () => {
  it('conta CRLF, LF e CR isolado como uma quebra cada', () => {
    const index = new LineIndex('a\r\nb\nc\rd')
    expect(index.lineCount).toBe(4)
    expect([0, 3, 5, 7].map((offset) => index.lineOf(offset))).toEqual([1, 2, 3, 4])
    expect(index.lineEnd(1)).toBe(1)
    expect(index.lineEnd(4)).toBe(8)
  })

  it('linha e coluna do início e do último caractere do trecho', () => {
    const index = new LineIndex('abc\r\ndefgh')
    expect(index.span(6, 9)).toEqual({ start: 6, end: 9, line: 2, column: 2, endLine: 2, endColumn: 4 })
    expect(index.span(1, 7)).toMatchObject({ line: 1, column: 2, endLine: 2, endColumn: 2 })
  })
})

describe('treeOffsets', () => {
  it('cada trecho é exatamente a instrução no texto, sem o espaço antes dela', () => {
    const tree = parse(LAB_SRD)
    const offsets = treeOffsets(tree)
    tree.items.forEach((item, index) => {
      expect(LAB_SRD.slice(offsets[index].start, offsets[index].end)).toBe(print({ items: [{ ...item, lead: '' }], tail: '' }))
    })
  })

  it('cada atributo é exatamente nome, separador e valor', () => {
    const source = 'text(band=detail  x = "1"\r\n name=t_a )'
    const tree = parse(source)
    const [item] = tree.items
    const [offsets] = treeOffsets(tree)
    if (item.body.kind !== 'attrs') throw new Error('esperados atributos')
    expect(offsets.attrs.map((attr) => source.slice(attr.start, attr.end))).toEqual(['band=detail', 'x = "1"', 'name=t_a'])
    expect(offsets.attrs.map((attr) => source.slice(attr.valueStart, attr.end))).toEqual(item.body.attrs.map((attr) => attr.raw))
  })
})

describe('excerpt', () => {
  const source = ['release 22;', 'text(band=detail', ' x="1" name=t_a )', 'detail(height=10 )'].join('\n')
  const index = new LineIndex(source)
  const start = source.indexOf('text(')
  const end = source.indexOf(')', start) + 1
  const span = index.span(start, end)

  it('mostra as linhas da instrução, marcando só a instrução e o atributo em destaque', () => {
    const focusStart = source.indexOf('x="1"')
    const shown = excerpt(index, span, index.span(focusStart, focusStart + 5), 1000)
    expect(shown.lines.map((line) => line.number)).toEqual([2, 3])
    const text = (kind: string) =>
      shown.lines.flatMap((line) => line.parts.filter((part) => part.kind === kind).map((part) => part.text)).join('|')
    expect(text('focus')).toBe('x="1"')
    expect(text('element')).toBe('text(band=detail| | name=t_a )')
    expect(text('context')).toBe('')
    expect(shown).toMatchObject({ cutBefore: false, cutAfter: false })
  })

  it('o trecho mostrado, sem as quebras, é o texto do arquivo', () => {
    const shown = excerpt(index, span, null, 1000)
    expect(shown.lines.map((line) => line.parts.map((part) => part.text).join('')).join('\n')).toBe(source.slice(start, end))
  })

  it('instrução longa: janela em volta do destaque, com o corte informado', () => {
    const long = `data(${'"v",'.repeat(5000)}"alvo" )`
    const longIndex = new LineIndex(long)
    const target = long.indexOf('"alvo"')
    const shown = excerpt(longIndex, longIndex.span(0, long.length), longIndex.span(target, target + 6), 1000)
    expect(shown.cutBefore).toBe(true)
    expect(shown.shown).toBeLessThanOrEqual(1000)
    expect(shown.total).toBe(long.length)
    expect(shown.lines[0].parts.some((part) => part.kind === 'focus' && part.text === '"alvo"')).toBe(true)
  })
})
