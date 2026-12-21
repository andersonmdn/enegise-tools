// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parse, print, SrdSyntaxError } from '@/features/datawindow-editor/syntax'
import { createRandom, generateDocument } from './generator'

/** Escrito à mão e fictício. Não substitui os fixtures exportados pelo PowerBuilder (F0-06). */
const SAMPLE = [
  '$PBExportHeader$d_exemplo.srd',
  '$PBExportComments$Exemplo fictício',
  'release 22;',
  'datawindow(units=0 timer_interval=0 color=16777215 processing=0  print.margin.left = 110 )',
  'header(height=100 color="536870912" ) footer(height=0 )',
  'detail(height=92 color="536870912~tif(getrow() = 1, 255, 0)" )',
  'table(column=(type=decimal(2) updatewhereclause=yes name=valor dbname="EXEMPLO.VALOR" )',
  ' column=(type=char(10) name=texto dbname="texto" values="A\tA/B\tB/" )',
  ' retrieve="SELECT ~"EX~".~"VALOR~",',
  '\t\ttext(c) AS texto, column(d)',
  '',
  '  FROM ~"EX~"   WHERE a = :ra_a~t" arguments=(("ra_a", string),("ra_b", number)) )',
  'text(band=header alignment="2" text="Valor ~"bruto~" ~~ (R$)" x="5" y="8" )',
  'column(band=detail id=1 x="5" y="4" edit.limit=0 )',
  'instrucao_futura(a=(b=(c="))")) d=1)',
  'data(1,"a",null,)',
  'jsgen()',
]

const roundTrip = (source: string) => expect(print(parse(source)) === source).toBe(true)

describe('print(parse(texto)) === texto', () => {
  it.each([
    ['CRLF', SAMPLE.join('\r\n') + '\r\n'],
    ['LF', SAMPLE.join('\n')],
    ['finais de linha misturados', SAMPLE.map((l, i) => l + ['\r\n', '\n', '\r'][i % 3]).join('')],
    ['espaços no início e no fim', `\r\n \t${SAMPLE.slice(2).join('\r\n')} \t\r\n\r\n`],
  ])('documento completo, %s', (_name, source) => {
    expect(print(parse(source))).toBe(source)
  })

  it('não altera o documento ao imprimir mais de uma vez', () => {
    const source = SAMPLE.join('\r\n')
    const tree = parse(source)
    const before = structuredClone(tree)
    expect([print(tree), print(tree)]).toEqual([source, source])
    expect(tree).toEqual(before)
  })
})

describe('documentos gerados', () => {
  const SEEDS = Array.from({ length: 2000 }, (_, seed) => seed)

  it('o gerador é determinístico', () => {
    expect(generateDocument(7)).toEqual(generateDocument(7))
    expect(generateDocument(7).source).not.toBe(generateDocument(8).source)
  })

  it('encontra a estrutura esperada e reconstrói o original', () => {
    for (const seed of SEEDS) {
      const expected = generateDocument(seed)
      const tree = parse(expected.source)
      const items = tree.items.map(({ lead, keyword, body }) => ({ lead, keyword, body }))
      expect({ items, tail: tree.tail }, `semente ${seed}`).toEqual({
        items: expected.items,
        tail: expected.tail,
      })
      expect(print(tree) === expected.source, `semente ${seed}`).toBe(true)
    }
  })

  it('texto danificado é recusado com posição válida ou preservado por inteiro', () => {
    let refused = 0
    for (const seed of SEEDS) {
      const { source } = generateDocument(seed)
      const random = createRandom(seed + 1_000_000)
      const at = Math.floor(random() * source.length)
      const removed = source.slice(0, at) + source.slice(at + 1)
      const inserted = source.slice(0, at) + '"()~=;'[Math.floor(random() * 6)] + source.slice(at)
      for (const damaged of [source.slice(0, at), removed, inserted]) {
        try {
          roundTrip(damaged)
        } catch (error) {
          if (!(error instanceof SrdSyntaxError)) throw error
          const lines = damaged.split(/\r\n|\r|\n/)
          expect(error.line).toBeLessThanOrEqual(lines.length)
          expect(error.column).toBeGreaterThanOrEqual(1)
          expect(error.column).toBeLessThanOrEqual(lines[error.line - 1].length + 1)
          refused++
        }
      }
    }
    expect(refused).toBeGreaterThan(SEEDS.length)
  })

  it('um documento cortado dentro de qualquer instrução é recusado', () => {
    const source = SAMPLE.slice(2).join('\r\n')
    const ends = new Set<number>()
    let offset = 0
    for (const item of parse(source).items) {
      const full = print({ items: [item], tail: '' }).length
      for (let space = 0; space <= item.lead.length; space++) ends.add(offset + space)
      offset += full
    }
    ends.add(offset)
    ends.delete(0)
    for (let at = 0; at < source.length; at++) {
      if (ends.has(at)) roundTrip(source.slice(0, at))
      else expect(() => parse(source.slice(0, at)), `corte em ${at}`).toThrow(SrdSyntaxError)
    }
  })
})
