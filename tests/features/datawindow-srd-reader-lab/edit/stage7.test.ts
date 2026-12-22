import { describe, expect, it } from 'vitest'
import { parse, print, type SrdTree } from '@/features/datawindow-editor/syntax'
import { prepareExport } from '@/features/datawindow-srd-reader-lab/edit/export'
import { relocate } from '@/features/datawindow-srd-reader-lab/edit/layout'
import { outgoingReferences, removalImpact } from '@/features/datawindow-srd-reader-lab/edit/references'
import {
  attrRaw,
  bandMoveProblem,
  columnsOfField,
  compareTrees,
  createControl,
  declaredBands,
  duplicateControls,
  insertionPoint,
  isColumnInstanceName,
  moveToBand,
  nameOf,
  patchItems,
  removeItems,
  writeAttr,
} from '@/features/datawindow-srd-reader-lab/edit/structure'
import { metricsOf, SYNTHETIC_KINDS, syntheticItem, syntheticSource, type SyntheticKind } from '@/features/datawindow-srd-reader-lab/edit/synthetic'
import { pickColumnTemplate, pickTemplate } from '@/features/datawindow-srd-reader-lab/edit/templates'
import { adaptTree } from '@/features/datawindow-srd-reader-lab/model/adapt'
import { dataFields } from '@/features/datawindow-srd-reader-lab/model/fields'
import { countLineEndings } from '@/features/datawindow-srd-reader-lab/read/decode'
import { pbColor, shapeLook } from '@/features/datawindow-srd-reader-lab/rendering/shapes'
import { EMPTY_LAYOUT_SRD, REPEAT_SRD, REPEAT_TABLE } from '../fixtures'

/**
 * Etapa 7: Columns repetidas, modelos sintéticos, mudança de banda, referências de saída e
 * aparência das formas, sobre os SRDs fictícios `REPEAT_SRD` e `EMPTY_LAYOUT_SRD`.
 */

const tree = parse(REPEAT_SRD)
const keyOf = (source: SrdTree, name: string) => source.items.find((item) => nameOf(item) === name)!.key
const itemOf = (source: SrdTree, name: string) => source.items.find((item) => nameOf(item) === name)!
const PX = metricsOf((_, px) => px)

function exportOf(working: SrdTree, text = REPEAT_SRD, original = tree) {
  return prepareExport({ text, tree: original, encoding: 'utf-16le', bom: true, lineEndings: countLineEndings(text) }, working)
}

function minter() {
  let n = 0
  return () => `n${++n}`
}

describe('Columns repetidas (COLUMN_REPEAT_EXAMPLE, forma sintética)', () => {
  it('lê dois objetos visuais do mesmo campo com identidades próprias e a mesma definição', () => {
    const document = adaptTree(tree, REPEAT_SRD)
    const fields = dataFields(document)
    expect(fields.map((field) => field.usages.length)).toEqual([1, 2, 0])
    const [first, second] = fields[1].usages.map((id) => document.elements.find((element) => element.id === id)!)
    expect([first.name, second.name]).toEqual(['situacao', 'situacao_1'])
    expect(first.tableColumnId).toBe(second.tableColumnId)
    expect(first.id).not.toBe(second.id)
    expect(columnsOfField(tree, 2)).toHaveLength(2)
  })

  it('nome de objeto: o do campo ou <campo>_N, nunca outro sufixo', () => {
    expect(isColumnInstanceName('situacao', 'situacao')).toBe(true)
    expect(isColumnInstanceName('SITUACAO_12', 'situacao')).toBe(true)
    expect(isColumnInstanceName('situacao_a', 'situacao')).toBe(false)
    expect(isColumnInstanceName('situacao_', 'situacao')).toBe(false)
    expect(isColumnInstanceName('outro', 'situacao')).toBe(false)
  })

  it('insere outro objeto para campo já representado, copiando o estilo do próprio campo; table(...) intacta', () => {
    const document = adaptTree(tree, REPEAT_SRD)
    const field = dataFields(document)[1]
    const pick = pickColumnTemplate(document.elements, field.id)
    expect(pick.ok && pick.source === 'document' && pick.element.name).toBe('situacao')
    const working = createControl(
      tree,
      { templateKey: (pick as { element: { id: string } }).element.id, band: 'summary', geometry: { kind: 'box', x: 5, y: 2, width: 50, height: 16 }, text: null, fieldIndex: 2 },
      'n1',
    )
    const added = working.items.find((item) => item.key === 'n1')!
    expect([attrRaw(added, 'id'), nameOf(added), attrRaw(added, 'band'), attrRaw(added, 'checkbox.on')]).toEqual(['2', 'situacao_2', 'summary', '"S"'])
    const result = exportOf(working)
    expect(result.ok).toBe(true)
    const text = print(working)
    expect(text).toContain(REPEAT_TABLE)
    expect(dataFields(adaptTree(parse(text), text))[1].usages).toHaveLength(3)
  })

  it('duplica Column, edita cada objeto sem afetar o outro e reimporta independentes', () => {
    let working = duplicateControls(tree, [keyOf(tree, 'codigo')], minter(), 0, 30)
    working = patchItems(working, ['n1'], (item) => writeAttr(item, 'width', '"90"'))
    working = patchItems(working, [keyOf(tree, 'codigo')], (item) => writeAttr(item, 'font.weight', '"700"'))
    const result = exportOf(working)
    expect(result.ok).toBe(true)
    const reread = parse(print(working))
    const original = itemOf(reread, 'codigo')
    const copy = itemOf(reread, 'codigo_1')
    expect([attrRaw(original, 'id'), attrRaw(copy, 'id')]).toEqual(['1', '1'])
    expect([attrRaw(original, 'width'), attrRaw(copy, 'width')]).toEqual(['"60"', '"90"'])
    expect([attrRaw(original, 'font.weight'), attrRaw(copy, 'font.weight')]).toEqual(['"700"', '"400"'])
    expect([attrRaw(original, 'y'), attrRaw(copy, 'y')]).toEqual(['"4"', '"34"'])
  })

  it('excluir um objeto mantém a definição e o outro objeto; nome próprio citado por propriedade bloqueia', () => {
    const without = removeItems(tree, [keyOf(tree, 'situacao')])
    expect(exportOf(without).ok).toBe(true)
    expect(print(without)).toContain(REPEAT_TABLE)
    expect(columnsOfField(without, 2).map(nameOf)).toEqual(['situacao_1'])
    // situacao_1 é citado como propriedade (t_info): remover quebraria a referência.
    expect(removalImpact(tree, [keyOf(tree, 'situacao_1')]).blocked).toMatch(/situacao_1 é citado por text t_info/)
    // Com t_info removido junto, a remoção passa.
    expect(removalImpact(tree, [keyOf(tree, 'situacao_1'), keyOf(tree, 't_info')]).blocked).toBeNull()
  })

  it('valor citado pelo nome de objeto repetido (não é campo) também bloqueia', () => {
    const cited = patchItems(tree, [keyOf(tree, 'c_soma')], (item) => writeAttr(item, 'expression', '"codigo_1 + 1"'))
    const copy = duplicateControls(cited, [keyOf(tree, 'codigo')], minter(), 0, 30)
    expect(removalImpact(copy, ['n1']).blocked).toMatch(/codigo_1/)
    // O objeto com o nome do campo, citado só pelo valor: aviso, não bloqueio.
    expect(removalImpact(tree, [keyOf(tree, 'codigo')])).toMatchObject({ blocked: null, warnings: [expect.stringMatching(/dado codigo/)] })
  })
})

describe('modelos sintéticos (criação sem modelo no arquivo)', () => {
  it.each(SYNTHETIC_KINDS.map((kind) => [kind]))('%s: o parser lê, o adaptador desenha e não há expressão nem $$HEX$$', (kind: SyntheticKind) => {
    const source = syntheticSource(kind, PX)
    expect(print(parse(source))).toBe(source)
    expect(source).not.toMatch(/~t|\$\$HEX/)
    const item = syntheticItem(kind, PX, 'k')
    expect(item.keyword).toBe(kind)
    const text = `detail(height=100 )\r\n${source}`
    const element = adaptTree(parse(text), text).elements.find((candidate) => candidate.keyword === kind)!
    expect(element.category).toBe('control')
    expect(element.geometry).not.toBeNull()
  })

  it('medidas dependem da unidade: 1 pixel vira 5 PBU de traço; nunca zero', () => {
    expect(metricsOf((axis, px) => (axis === 'x' ? px * 4.57 : px * 4)).penWidth).toBe(5)
    expect(metricsOf(() => 0).penWidth).toBe(1)
  })

  it('documento só com bandas e table(...): cria cada tipo sintético depois de table, exporta e reimporta', () => {
    const empty = parse(EMPTY_LAYOUT_SRD)
    const document = adaptTree(empty, EMPTY_LAYOUT_SRD)
    expect(insertionPoint(empty)).toBe(empty.items.find((item) => item.keyword === 'table')!.key)
    let working = empty
    for (const kind of SYNTHETIC_KINDS) {
      const pick = pickTemplate(document.elements, kind)
      expect(pick.ok && pick.source).toBe('synthetic')
      const geometry = kind === 'line' ? { kind: 'line' as const, x1: 0, y1: 50, x2: 100, y2: 50 } : { kind: 'box' as const, x: 10, y: 10, width: 40, height: 20 }
      working = createControl(
        working,
        {
          templateKey: '',
          synthetic: syntheticItem(kind, PX, 'modelo'),
          band: 'detail',
          geometry,
          text: kind === 'text' ? 'Novo' : kind === 'groupbox' ? 'Grupo' : null,
          expression: kind === 'compute' ? 'campo_unico * 2' : null,
          filename: kind === 'bitmap' ? 'imagem_ficticia.png' : null,
        },
        `n${kind}`,
      )
    }
    const result = exportOf(working, EMPTY_LAYOUT_SRD, empty)
    expect(result.ok).toBe(true)
    const text = print(working)
    const reread = adaptTree(parse(text), text)
    expect(reread.elements.filter((element) => element.category === 'control').map((element) => element.name)).toEqual([
      't_1', 'compute_1', 'l_1', 'r_1', 'rr_1', 'oval_1', 'gb_1', 'p_1',
    ])
    expect(text).toContain('expression="campo_unico * 2"')
    expect(text).toContain('filename="imagem_ficticia.png"')
    // Cada instrução nova começa em linha própria, com o CRLF do arquivo.
    expect(countLineEndings(text).kind).toBe('crlf')
  })

  it('Bitmap sintético exige o arquivo; Compute sintético exige a expressão', () => {
    const empty = parse(EMPTY_LAYOUT_SRD)
    const base = { templateKey: '', band: 'detail', geometry: { kind: 'box' as const, x: 0, y: 0, width: 10, height: 10 }, text: null }
    expect(() => createControl(empty, { ...base, synthetic: syntheticItem('bitmap', PX, 'm') }, 'n1')).toThrow(/arquivo da imagem/)
    expect(() => createControl(empty, { ...base, synthetic: syntheticItem('bitmap', PX, 'm'), filename: 'a~tb' }, 'n1')).toThrow(/expressão/)
    expect(() => createControl(empty, { ...base, synthetic: syntheticItem('compute', PX, 'm') }, 'n1')).toThrow(/expressão/)
    expect(() => createControl(empty, { ...base, band: 'foreground', synthetic: syntheticItem('text', PX, 'm') }, 'n1')).toThrow(/não declarada/)
  })
})

describe('mudar de banda', () => {
  it('bandas declaradas: as principais e as do group com level literal', () => {
    expect(declaredBands(tree)).toEqual(['header', 'summary', 'footer', 'detail', 'header.1', 'trailer.1'])
  })

  it('grava band e Y numa operação, preservando nome, id, demais atributos e ordem', () => {
    const key = keyOf(tree, 'situacao_1')
    const working = moveToBand(tree, new Map([[key, { band: 'trailer.1', geometry: { kind: 'box', x: 170, y: 0, width: 40, height: 16 } }]]))
    const moved = working.items.find((item) => item.key === key)!
    const before = tree.items.find((item) => item.key === key)!
    expect([attrRaw(moved, 'band'), attrRaw(moved, 'y'), attrRaw(moved, 'id'), nameOf(moved)]).toEqual(['trailer.1', '"0"', '2', 'situacao_1'])
    expect(working.items.map((item) => item.key)).toEqual(tree.items.map((item) => item.key))
    const unchanged = (item: typeof before) => item.body.kind === 'attrs' && item.body.attrs.filter((attr) => !['band', 'y'].includes(attr.name)).map((attr) => attr.raw)
    expect(unchanged(moved)).toEqual(unchanged(before))
    const result = exportOf(working)
    expect(result.ok && result.report.structure.values.map((value) => value.name).sort()).toEqual(['band', 'y'])
    const text = print(working)
    expect(text).toContain(REPEAT_TABLE)
    const reread = adaptTree(parse(text), text)
    expect(reread.bands.find((band) => band.id === 'trailer.1')!.elementIds).toHaveLength(1)
  })

  it('formas, Compute e Bitmap mudam de banda; o filename continua idêntico', () => {
    const moves = new Map([
      [keyOf(tree, 'p_codificada'), { band: 'detail', geometry: { kind: 'box' as const, x: 340, y: 70, width: 32, height: 32 } }],
      [keyOf(tree, 'c_soma'), { band: 'footer', geometry: { kind: 'box' as const, x: 10, y: 2, width: 80, height: 16 } }],
      [keyOf(tree, 'l_traco'), { band: 'header', geometry: { kind: 'line' as const, x1: 0, y1: 39, x2: 300, y2: 39 } }],
    ])
    const working = moveToBand(tree, moves)
    expect(exportOf(working).ok).toBe(true)
    expect(attrRaw(itemOf(working, 'p_codificada'), 'filename')).toBe(attrRaw(itemOf(tree, 'p_codificada'), 'filename'))
  })

  it('recusa banda não declarada, camada e o que não é controle; a exportação também confere', () => {
    const text = itemOf(tree, 't_titulo')
    expect(bandMoveProblem(tree, text, 'foreground')).toMatch(/não declarada/)
    expect(bandMoveProblem(tree, text, 'header.2')).toMatch(/não declarada/)
    const table = tree.items.find((item) => item.keyword === 'table')!
    expect(bandMoveProblem(tree, table, 'detail')).toMatch(/só controles/)
    const forged = patchItems(tree, [text.key], (item) => writeAttr(item, 'band', 'foreground'))
    expect(compareTrees(tree, forged)).toMatchObject({ ok: false, reason: expect.stringMatching(/banda não declarada/) })
    const renumbered = patchItems(tree, [keyOf(tree, 'situacao_1')], (item) => writeAttr(item, 'id', '3'))
    expect(compareTrees(tree, renumbered)).toMatchObject({ ok: false, reason: expect.stringMatching(/RN-02/) })
  })

  it('cópia de controle numa camada (foreground) continua exportável, como antes da etapa 7', () => {
    const text = `${REPEAT_SRD.trimEnd()}\r\ntext(band=foreground text="Marca" x="0" y="0" height="16" width="60" name=t_camada visible="1" )\r\n`
    const original = parse(text)
    const copy = duplicateControls(original, [keyOf(original, 't_camada')], minter(), 8, 8)
    expect(exportOf(copy, text, original).ok).toBe(true)
    // Mas mudar de banda para a camada continua recusado.
    expect(bandMoveProblem(original, itemOf(original, 't_titulo'), 'foreground')).toMatch(/não declarada/)
  })

  it('relocate encaixa o grupo na banda de destino mantendo as distâncias', () => {
    const items = [
      { id: 'a', band: 'detail', geometry: { kind: 'box' as const, x: 10, y: 90, width: 20, height: 20 } },
      { id: 'b', band: 'detail', geometry: { kind: 'box' as const, x: 40, y: 100, width: 20, height: 10 } },
    ]
    const out = relocate(items, 0, 0, 40)
    expect(out.get('a')).toMatchObject({ y: 20 })
    expect(out.get('b')).toMatchObject({ y: 30 })
    expect(relocate(items, -50, -200, 40).get('a')).toMatchObject({ x: 0, y: 0 })
  })
})

describe('referências de saída', () => {
  it('Compute que cita Compute e campo; text que cita propriedade de objeto repetido', () => {
    const dobro = outgoingReferences(tree, keyOf(tree, 'c_dobro'))
    expect(dobro.references.map((reference) => [reference.name, reference.keyword, reference.kinds])).toEqual([['c_soma', 'compute', ['value']]])
    const soma = outgoingReferences(tree, keyOf(tree, 'c_soma'))
    // codigo é campo e também objeto visual com o mesmo nome: aparece uma vez, ligado ao objeto.
    expect(soma.references.map((reference) => reference.name)).toEqual(['codigo'])
    const info = outgoingReferences(tree, keyOf(tree, 't_info'))
    expect(info.references.map((reference) => [reference.name, reference.kinds])).toEqual([['situacao_1', ['property']]])
  })
})

describe('aparência das formas (aproximada, V-04 pendente)', () => {
  const document = adaptTree(tree, REPEAT_SRD)
  const element = (name: string) => document.elements.find((candidate) => candidate.name === name)!

  it('cor RGB do PowerBuilder; cores do sistema e transparente não são traduzidas', () => {
    expect(pbColor(255)).toBe('#ff0000')
    expect(pbColor(65280)).toBe('#00ff00')
    expect(pbColor(16711680)).toBe('#0000ff')
    expect(pbColor(536870912)).toBeNull()
    expect(pbColor(-1)).toBeNull()
  })

  it('traço, estilo e preenchimento por tipo', () => {
    expect(shapeLook(element('l_traco'))).toEqual({ stroke: '#ff0000', dash: 'dash', fill: { kind: 'none' } })
    expect(shapeLook(element('r_bloco'))).toEqual({ stroke: '#000000', dash: 'solid', fill: { kind: 'solid', color: '#00ff00' } })
    expect(shapeLook(element('rr_moldura')).fill).toEqual({ kind: 'none' })
    expect(shapeLook(element('oval_marca')).dash).toBe('dot')
  })
})
