// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parse } from '@/features/datawindow-editor/syntax'
import { adaptTree } from '@/features/datawindow-srd-reader-lab/model/adapt'
import { indexElements } from '@/features/datawindow-srd-reader-lab/model/labels'
import type { LabDocument, LabElement } from '@/features/datawindow-srd-reader-lab/model/types'
import { LAB_SRD } from '../fixtures'

const tree = parse(LAB_SRD)
const doc = adaptTree(tree, LAB_SRD)

function byName(document: LabDocument, name: string): LabElement {
  const found = [...indexElements(document).values()].find((element) => element.name === name)
  if (!found) throw new Error(`elemento ${name} ausente`)
  return found
}

function adapt(source: string): LabDocument {
  return adaptTree(parse(source), source)
}

describe('adaptTree: nada da árvore é descartado', () => {
  it('um elemento por instrução, com a mesma identidade e na mesma ordem', () => {
    expect(doc.elements.map((element) => element.id)).toEqual(tree.items.map((item) => item.key))
    expect(doc.elements.map((element) => element.keyword)).toEqual(tree.items.map((item) => item.keyword))
  })

  it('todos os atributos, com o valor original preservado', () => {
    tree.items.forEach((item, index) => {
      const element = doc.elements[index]
      if (item.body.kind === 'raw') {
        expect(element.attrs).toBeNull()
        expect(element.rawText).toBe(item.body.text)
      } else {
        expect(element.attrs?.map((attr) => [attr.name, attr.raw])).toEqual(item.body.attrs.map((attr) => [attr.name, attr.raw]))
      }
    })
  })

  it('não altera a árvore recebida', () => {
    const before = JSON.stringify(tree)
    adaptTree(tree, LAB_SRD)
    expect(JSON.stringify(tree)).toBe(before)
  })

  it('anota a linha de início de cada instrução, contando CRLF como uma quebra', () => {
    expect(doc.elements.map((element) => element.line)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23])
  })
})

describe('adaptTree: categorias', () => {
  it('separa metadados, documento, bandas, grupo, tabela, controles e o resto', () => {
    const categories = Object.fromEntries(doc.elements.map((element) => [element.name ?? element.keyword, element.category]))
    expect(categories).toMatchObject({
      $PBExportHeader$: 'metadata',
      $PBExportComments$: 'metadata',
      release: 'metadata',
      datawindow: 'document',
      header: 'band',
      detail: 'band',
      table: 'table',
      group: 'group',
      t_nome: 'control',
      c_total: 'control',
      l_sep: 'control',
      r_faixa: 'control',
      r_sub: 'unrepresented',
      g_camada: 'unrepresented',
      htmltable: 'other',
      data: 'other',
    })
  })

  it('lê units sem converter', () => {
    expect(doc.units).toBe('1')
  })
})

describe('adaptTree: bandas', () => {
  it('na ordem do PowerBuilder, com as bandas de grupo vindas de group(...)', () => {
    expect(doc.bands.map((band) => [band.id, band.height])).toEqual([
      ['header', 40],
      ['header.1', 20],
      ['detail', 24],
      ['trailer.1', 16],
      ['summary', 12],
      ['footer', 10],
    ])
  })

  it('cada controle fica na sua banda', () => {
    const names = (id: string) =>
      doc.bands.find((band) => band.id === id)!.elementIds.map((elementId) => indexElements(doc).get(elementId)!.name)
    expect(names('header')).toEqual(['t_nome', 'l_sep'])
    expect(names('header.1')).toEqual(['r_faixa'])
    expect(names('trailer.1')).toEqual(['c_total'])
    expect(names('detail')).toEqual([null, 't_oculto', 't_dinamico', 'r_sub'])
  })

  it('banda sem altura fica null e gera aviso', () => {
    const result = adapt('detail(color="0" )\ntext(band=detail text="a" x="1" y="1" height="5" width="5" )')
    expect(result.bands).toMatchObject([{ id: 'detail', height: null }])
    expect(result.diagnostics).toContainEqual(expect.objectContaining({ category: 'visual-limit', message: expect.stringMatching(/Detail sem altura/) }))
  })

  it('banda repetida: usa a primeira, avisa e mantém as duas instruções', () => {
    const result = adapt('detail(height=10 )\ndetail(height=20 )')
    expect(result.elements).toHaveLength(2)
    expect(result.bands).toMatchObject([{ id: 'detail', height: 10, sourceId: result.elements[0].id }])
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ elementId: result.elements[1].id, message: expect.stringMatching(/mais de uma vez/) }),
    )
  })

  it('group sem level usa a ordem e avisa', () => {
    const result = adapt('group(header.height=5 trailer.height=6 )')
    expect(result.bands.map((band) => band.id)).toEqual(['header.1', 'trailer.1'])
    expect(result.diagnostics.some((d) => /sem level/.test(d.message))).toBe(true)
  })
})

describe('adaptTree: controles e geometria', () => {
  it('lê posição e tamanho de inteiros literais', () => {
    expect(byName(doc, 't_nome')).toMatchObject({
      control: 'text',
      caption: 'SEGREDO_ROTULO',
      geometry: { kind: 'box', x: 10, y: 8, width: 120, height: 16 },
      notDrawnReason: null,
    })
    expect(byName(doc, 'l_sep').geometry).toEqual({ kind: 'line', x1: 0, y1: 38, x2: 400, y2: 38 })
    expect(byName(doc, 'c_total').caption).toBe('count(codigo for group 1)')
  })

  it('posição por expressão não é avaliada: sem desenho e com motivo', () => {
    expect(byName(doc, 't_dinamico')).toMatchObject({ geometry: null, notDrawnReason: 'x definido por expressão' })
  })

  it('posição ausente não é inventada', () => {
    const element = adapt('detail(height=10 )\ntext(band=detail text="a" x="1" )').elements[1]
    expect(element).toMatchObject({ geometry: null, notDrawnReason: 'y ausente; width ausente; height ausente' })
  })

  it('banda não declarada e camada não são desenhadas', () => {
    expect(byName(doc, 'g_camada')).toMatchObject({ geometry: null, notDrawnReason: expect.stringMatching(/camada foreground/) })
    const undeclared = adapt('detail(height=10 )\ntext(band=header text="a" x="1" y="1" height="5" width="5" )').elements[1]
    expect(undeclared).toMatchObject({ geometry: null, notDrawnReason: 'banda header não declarada no SRD' })
  })

  it('tipo sem representação mantém a área para o marcador tracejado', () => {
    expect(byName(doc, 'r_sub')).toMatchObject({
      category: 'unrepresented',
      geometry: { kind: 'box', x: 220, y: 0, width: 70, height: 20 },
      notDrawnReason: expect.stringMatching(/sem representação visual/),
    })
  })

  it('controle sem band não é tratado como controle desenhado', () => {
    expect(adapt('text(text="a" x="1" y="1" height="5" width="5" )').elements[0].category).toBe('other')
  })

  it('largura do conteúdo vem dos controles desenhados', () => {
    expect(doc.contentWidth).toBe(400)
  })
})

describe('adaptTree: fonte de dados', () => {
  it('divide as colunas de table(...) com o próprio parser', () => {
    const table = doc.elements.find((element) => element.category === 'table')!
    expect(table.children.map((column) => [column.name, column.caption])).toEqual([
      ['SEGREDO_NOME', 'char(20)'],
      ['codigo', 'long'],
    ])
    expect(table.attrs?.map((attr) => attr.name)).toEqual(['column', 'column', 'retrieve'])
  })

  it('column(id=1) aponta para a primeira coluna e usa o nome dela como legenda', () => {
    const column = doc.elements.find((element) => element.control === 'column')!
    expect(column.tableColumnId).toBe(doc.elements.find((e) => e.category === 'table')!.children[0].id)
    expect(column.caption).toBe('SEGREDO_NOME')
  })

  it('coluna que não forma atributos fica bruta, com diagnóstico', () => {
    const result = adapt('table(column=(a b) )')
    expect(result.elements[0].children[0]).toMatchObject({ attrs: null, rawText: '(a b)' })
    expect(result.diagnostics.some((d) => /não pôde ser dividida/.test(d.message))).toBe(true)
  })
})

describe('adaptTree: valores', () => {
  it('distingue texto, inteiro, expressão, composto e literal', () => {
    const readings = Object.fromEntries(byName(doc, 't_dinamico').attrs!.map((attr) => [attr.name, [attr.reading, attr.value]]))
    expect(readings).toMatchObject({
      band: ['literal', 'detail'],
      text: ['text', 'Dinamico'],
      x: ['expression', '0\tif(1=1, 5, 10)'],
      y: ['integer', '4'],
    })
    const group = doc.elements.find((element) => element.category === 'group')!
    expect(group.attrs!.find((attr) => attr.name === 'by')).toMatchObject({ reading: 'composite', value: '("codigo" )' })
  })

  it('resolve escapes só para exibir', () => {
    const attr = adapt('x(t="a ~"b~" ~~ c" )').elements[0].attrs![0]
    expect(attr).toMatchObject({ raw: '"a ~"b~" ~~ c"', value: 'a "b" ~ c', reading: 'text' })
  })
})

describe('adaptTree: diagnósticos', () => {
  it('distingue limitação visual de limitação do laboratório, sem erro de sintaxe', () => {
    const categories = new Set(doc.diagnostics.map((d) => d.category))
    expect(categories).toEqual(new Set(['visual-limit', 'lab-limit']))
  })

  it('cada elemento não desenhado ou não interpretado tem diagnóstico apontando para ele', () => {
    const flagged = new Set(doc.diagnostics.map((d) => d.elementId))
    for (const name of ['t_dinamico', 'r_sub', 'g_camada']) expect(flagged.has(byName(doc, name).id)).toBe(true)
    for (const keyword of ['htmltable', 'data']) {
      expect(flagged.has(doc.elements.find((e) => e.keyword === keyword)!.id)).toBe(true)
    }
  })

  it('avisa sobre unidades, cores, expressões e visible="0"', () => {
    const messages = doc.diagnostics.map((d) => d.message).join('\n')
    expect(messages).toMatch(/units=1.*V-03/)
    expect(messages).toMatch(/V-04/)
    expect(messages).toMatch(/visible="0"/)
  })

  it('mensagens não repetem valores do arquivo', () => {
    expect(doc.diagnostics.map((d) => d.message).join('\n')).not.toMatch(/SEGREDO_/)
  })

  it('sem datawindow e sem bandas, avisa', () => {
    const messages = adapt('release 22;').diagnostics.map((d) => d.message).join('\n')
    expect(messages).toMatch(/datawindow\(\.\.\.\) não encontrada/)
    expect(messages).toMatch(/Nenhuma banda/)
  })
})
