// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parse } from '@/features/datawindow-editor/syntax'
import { adaptTree } from '@/features/datawindow-srd-reader-lab/model/adapt'
import { indexElements, usedAttributes } from '@/features/datawindow-srd-reader-lab/model/labels'
import type { LabDocument } from '@/features/datawindow-srd-reader-lab/model/types'
import { hasHexMarker, readAttr, splitExpression } from '@/features/datawindow-srd-reader-lab/model/values'
import { LAB_SRD, LAB_SRD_LINES } from '../fixtures'

function adapt(source: string): LabDocument {
  return adaptTree(parse(source), source)
}

const doc = adapt(LAB_SRD)
const slice = (span: { start: number; end: number } | null) => (span ? LAB_SRD.slice(span.start, span.end) : null)

describe('adaptTree: origem no SRD', () => {
  it('cada instrução aponta exatamente para o seu texto no arquivo', () => {
    // Linhas de LAB_SRD que começam uma instrução; a table ocupa três linhas.
    const statements = LAB_SRD_LINES.filter((line) => line !== '' && !line.startsWith(' '))
    doc.elements.forEach((element, index) => {
      expect(element.span).not.toBeNull()
      expect(slice(element.span)!.startsWith(statements[index].replace(/ $/, ''))).toBe(true)
      expect(element.span!.line).toBe(element.line)
      expect(element.span!.column).toBe(1)
    })
    const table = doc.elements.find((element) => element.category === 'table')!
    expect(table.span).toMatchObject({ line: 9, endLine: 11 })
  })

  it('cada atributo aponta para nome=valor, com linha e coluna', () => {
    const text = doc.elements.find((element) => element.name === 't_nome')!
    for (const attr of text.attrs!) expect(slice(attr.span)).toBe(`${attr.name}=${attr.raw}`)
    const x = text.attrs!.find((attr) => attr.name === 'x')!
    expect(x.span).toMatchObject({ line: 13, column: LAB_SRD_LINES[12].indexOf('x="10"') + 1 })
  })

  it('colunas de table(...) apontam para o próprio column=(...), inclusive na linha seguinte', () => {
    const [first, second] = doc.elements.find((element) => element.category === 'table')!.children
    expect(slice(first.span)).toMatch(/^column=\(type=char\(20\)/)
    expect(second.span).toMatchObject({ line: 10, column: 2 })
    expect(second.line).toBe(10)
    for (const attr of second.attrs!) expect(slice(attr.span)).toBe(`${attr.name}=${attr.raw}`)
  })

  it('instruções repetidas têm identidades e posições distintas', () => {
    const source = ['detail(height=10 )', 'text(band=detail text="a" x="1" y="1" height="1" width="1" )', 'text(band=detail text="a" x="1" y="1" height="1" width="1" )'].join('\n')
    const repeated = adapt(source)
    const [a, b] = repeated.elements.filter((element) => element.keyword === 'text')
    expect(a.id).not.toBe(b.id)
    expect([a.span!.line, b.span!.line]).toEqual([2, 3])
    expect(source.slice(a.span!.start, a.span!.end)).toBe(source.slice(b.span!.start, b.span!.end))
  })

  it('texto diferente do da árvore: nenhuma posição é inventada e o motivo é dito', () => {
    const other = adaptTree(parse(LAB_SRD), LAB_SRD.replaceAll('\r\n', '\n'))
    expect(other.source.status).toBe('unavailable')
    const all = [...indexElements(other).values()]
    expect(all.every((element) => element.span === null)).toBe(true)
    expect(all.flatMap((element) => element.attrs ?? []).every((attr) => attr.span === null)).toBe(true)
    expect(other.diagnostics.some((diagnostic) => /Posições de origem indisponíveis/.test(diagnostic.message))).toBe(true)
  })

  it('o documento guarda o índice do próprio texto, para mostrar a origem', () => {
    expect(doc.source.status).toBe('exact')
    if (doc.source.status === 'exact') expect(doc.source.index.text).toBe(LAB_SRD)
  })
})

describe('adaptTree: identidade dos diagnósticos', () => {
  it('ids únicos e iguais a cada leitura do mesmo texto', () => {
    const ids = doc.diagnostics.map((diagnostic) => diagnostic.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(adapt(LAB_SRD).diagnostics.map((diagnostic) => diagnostic.id)).toEqual(ids)
  })

  it('todo diagnóstico ligado aponta para um elemento que existe', () => {
    const index = indexElements(doc)
    for (const diagnostic of doc.diagnostics) {
      if (diagnostic.elementId !== null) expect(index.has(diagnostic.elementId)).toBe(true)
    }
  })

  it('diagnóstico de instrução repetida aponta para a ocorrência certa', () => {
    const source = ['detail(height=10 )', 'detail(height=20 )'].join('\n')
    const repeated = adapt(source)
    const warning = repeated.diagnostics.find((diagnostic) => /mais de uma vez/.test(diagnostic.message))!
    expect(warning.elementId).toBe(repeated.elements[1].id)
    expect(warning.line).toBe(2)
  })
})

describe('adaptTree: $$HEX$$', () => {
  it('aponta os atributos com $$HEX$$ sem decodificar nem repetir o conteúdo', () => {
    const source = ['detail(height=10 )', 'text(band=detail text="a$$HEX1$$e900$$ENDHEX$$b" x="1" y="1" height="1" width="1" name=t_hex )'].join('\n')
    const hex = adapt(source)
    const text = hex.elements[1]
    expect(text.attrs!.find((attr) => attr.name === 'text')!.value).toBe('a$$HEX1$$e900$$ENDHEX$$b')
    const diagnostic = hex.diagnostics.find((item) => item.elementId === text.id && /HEX/.test(item.message))!
    expect(diagnostic.message).toBe('text(...) tem $$HEX...$$ não decodificado em text')
    expect(hex.diagnostics.some((item) => /V-05/.test(item.message))).toBe(true)
  })
})

describe('leitura de valores', () => {
  it('separa valor padrão e expressão sem avaliar', () => {
    expect(splitExpression(readAttr('x', '"0~tif(a > 1, 5, 10)"'))).toEqual({ defaultValue: '0', expression: 'if(a > 1, 5, 10)' })
    expect(splitExpression(readAttr('t', '"a~~tb~tc"'))).toEqual({ defaultValue: 'a~tb', expression: 'c' })
    expect(splitExpression(readAttr('t', '"texto"'))).toBeNull()
  })

  it('detecta marca $$HEX sem decodificar', () => {
    expect(hasHexMarker('"$$HEX2$$e900e900$$ENDHEX$$"')).toBe(true)
    expect(hasHexMarker('"HEX"')).toBe(false)
  })

  it('distingue atributos usados no desenho dos demais', () => {
    const text = doc.elements.find((element) => element.name === 't_nome')!
    const used = usedAttributes(text)
    expect(['x', 'y', 'width', 'height', 'band', 'text'].every((name) => used.has(name))).toBe(true)
    expect(used.has('alignment')).toBe(false)
  })
})

describe('adaptTree: volume', () => {
  it('muitos controles e propriedades: nada é descartado e as posições continuam exatas', () => {
    const lines = ['release 22;', 'datawindow(units=0 )', 'detail(height=4000 )']
    const extra = Array.from({ length: 40 }, (_, i) => `p${i}="v${i}"`).join(' ')
    for (let i = 0; i < 2000; i++) {
      lines.push(`text(band=detail text="r${i}" x="${(i % 20) * 50}" y="${Math.floor(i / 20) * 20}" height="16" width="48" ${extra} name=t_${i} )`)
    }
    const source = lines.join('\r\n')
    const big = adapt(source)
    expect(big.elements).toHaveLength(2003)
    expect(big.bands[0].elementIds).toHaveLength(2000)
    const last = big.elements[2002]
    expect(last.attrs).toHaveLength(47)
    expect(last.span!.line).toBe(2003)
    expect(source.slice(last.span!.start, last.span!.end)).toBe(lines[2002])
  })
})
