import { describe, expect, it } from 'vitest'
import { parse, print, type SrdItem, type SrdTree } from '@/features/datawindow-editor/syntax'
import { prepareExport, type OriginalSource } from '@/features/datawindow-srd-reader-lab/edit/export'
import {
  attrRaw,
  compareTrees,
  createControl,
  duplicateControls,
  expectedText,
  nameOf,
  patchItems,
  readGeometry,
  removeAttr,
  removeItems,
  writeAttr,
  writeGeometries,
} from '@/features/datawindow-srd-reader-lab/edit/structure'
import { loadSrd } from '@/features/datawindow-srd-reader-lab/read/load'
import { LAB_SRD, LAYOUT_SRD, utf16, utf8 } from '../fixtures'

function keyOf(tree: SrdTree, name: string): string {
  const item = tree.items.find((candidate) => nameOf(candidate) === name)
  if (!item) throw new Error(name)
  return item.key
}

function item(tree: SrdTree, name: string): SrdItem {
  return tree.items.find((candidate) => nameOf(candidate) === name)!
}

function minter(start = 1) {
  let next = start
  return () => `n${next++}`
}

function loaded(bytes: Uint8Array) {
  const result = loadSrd({ name: 'd_layout_ficticio.srd', size: bytes.length }, bytes)
  if (result.status !== 'loaded') throw new Error(result.status)
  return result
}

function sourceOf(result: ReturnType<typeof loaded>): OriginalSource {
  return { ...result.original, encoding: result.decoding.encoding, bom: result.decoding.bom, lineEndings: result.decoding.lineEndings }
}

describe('estrutura: inclusão de atributos', () => {
  it('acrescenta ao fim, entre os atributos e o fecha-parênteses, com o espaço e o separador do último', () => {
    const tree = parse(LAYOUT_SRD)
    const next = patchItems(tree, [keyOf(tree, 't_a')], (target) => writeAttr(target, 'font.italic', '"1"'))
    expect(print(next)).toBe(LAYOUT_SRD.replace('name=t_a visible="1" )', 'name=t_a visible="1" font.italic="1" )'))
    // As demais instruções são as mesmas referências.
    expect(next.items.filter((candidate, index) => candidate !== tree.items[index])).toHaveLength(1)
  })

  it('troca o valor quando o atributo já existe e nunca duplica', () => {
    const tree = parse(LAYOUT_SRD)
    const next = patchItems(tree, [keyOf(tree, 't_c')], (target) => writeAttr(target, 'FONT.ITALIC', '"0"'))
    expect(print(next).match(/font\.italic/g)).toHaveLength(1)
    expect(attrRaw(item(next, 't_c'), 'font.italic')).toBe('"0"')
  })

  it('recusa atributo fora do catálogo, tipo sem inclusão e valor que o parser não aceita', () => {
    const tree = parse(LAYOUT_SRD)
    expect(() => writeAttr(item(tree, 't_a'), 'font.charset', '"0"')).toThrow(/fora do catálogo/)
    expect(() => writeAttr(item(tree, 'r_caixa'), 'font.italic', '"1"')).toThrow(/fora do catálogo/)
    expect(() => writeAttr(item(tree, 't_a'), 'font.face', '"Arial) x=(')).toThrow(/parser|valor/)
  })

  it('retira um atributo incluído', () => {
    const tree = parse(LAYOUT_SRD)
    const added = writeAttr(item(tree, 't_a'), 'font.underline', '"1"')
    expect(print({ items: [removeAttr(added, 'font.underline')], tail: '' })).toBe(print({ items: [item(tree, 't_a')], tail: '' }))
  })
})

describe('estrutura: geometria, duplicação, exclusão e criação', () => {
  it('grava a geometria em inteiros, mantendo a forma das aspas', () => {
    const tree = parse(LAB_SRD)
    const key = keyOf(tree, 't_nome')
    const next = writeGeometries(tree, new Map([[key, { kind: 'box', x: 11, y: 12, width: 13, height: 14 } as const]]))
    expect(readGeometry(item(next, 't_nome'))).toEqual({ kind: 'box', x: 11, y: 12, width: 13, height: 14 })
    expect(attrRaw(item(next, 't_nome'), 'x')).toBe('"11"')
  })

  it('duplica com identidade e nome próprios, logo depois do original e deslocado', () => {
    const tree = parse(LAYOUT_SRD)
    const next = duplicateControls(tree, [keyOf(tree, 't_b')], minter(), 8, 8)
    const index = next.items.findIndex((candidate) => candidate.key === 'n1')
    expect(next.items[index - 1].key).toBe(keyOf(tree, 't_b'))
    const copy = next.items[index]
    expect(nameOf(copy)).toBe('t_b_1')
    expect(readGeometry(copy)).toEqual({ kind: 'box', x: 38, y: 38, width: 60, height: 16 })
    expect(attrRaw(copy, 'text')).toBe('"Segundo"')
    expect(copy.lead).toBe('\r\n')
    // Segundo duplicado do mesmo original: nome seguinte, sem colidir.
    const again = duplicateControls(next, [keyOf(tree, 't_b')], minter(2), 8, 8)
    expect(nameOf(again.items.find((candidate) => candidate.key === 'n2')!)).toBe('t_b_2')
  })

  it('duplica Column como outro objeto do mesmo campo (etapa 7) e recusa o que não é controle', () => {
    const tree = parse(LAYOUT_SRD)
    const copy = duplicateControls(tree, [keyOf(tree, 'campo_a')], minter(), 8, 8)
    const added = copy.items.find((item) => item.key === 'n1')!
    expect([attrRaw(added, 'id'), nameOf(added), attrRaw(added, 'x')]).toEqual(['1', 'campo_a_1', '"208"'])
    // table(...) intacta: a cópia é só visual.
    expect(print(copy)).toContain(LAYOUT_SRD.split('\r\n').slice(7, 9).join('\r\n'))
    const table = tree.items.find((candidate) => candidate.keyword === 'table')!
    expect(() => duplicateControls(tree, [table.key], minter(), 8, 8)).toThrow()
  })

  it('exclui controles e protege bandas, table, htmltable e metadados', () => {
    const tree = parse(LAYOUT_SRD)
    const next = removeItems(tree, [keyOf(tree, 't_c'), keyOf(tree, 'campo_a')])
    expect(print(next)).toBe(LAYOUT_SRD.split('\r\n').filter((line) => !line.includes('name=t_c ') && !line.startsWith('column(')).join('\r\n'))
    for (const keyword of ['table', 'detail', 'htmltable', 'release', 'datawindow']) {
      const target = tree.items.find((candidate) => candidate.keyword === keyword)!
      expect(() => removeItems(tree, [target.key])).toThrow(/não pode ser excluído/)
    }
  })

  it('cria Text, Line e Rectangle a partir de um modelo do próprio arquivo', () => {
    const tree = parse(LAYOUT_SRD)
    let next = createControl(tree, { templateKey: keyOf(tree, 't_a'), band: 'header', geometry: { kind: 'box', x: 200, y: 10, width: 50, height: 16 }, text: 'Novo "rótulo"' }, 'n1')
    next = createControl(next, { templateKey: keyOf(tree, 'l_base'), band: 'detail', geometry: { kind: 'line', x1: 0, y1: 100, x2: 300, y2: 100 }, text: null }, 'n2')
    next = createControl(next, { templateKey: keyOf(tree, 'r_caixa'), band: 'header', geometry: { kind: 'box', x: 5, y: 5, width: 30, height: 20 }, text: null }, 'n3')
    const text = next.items.find((candidate) => candidate.key === 'n1')!
    expect(nameOf(text)).toBe('t_a_1')
    expect(attrRaw(text, 'band')).toBe('header')
    expect(attrRaw(text, 'text')).toBe('"Novo ~"rótulo~""')
    expect(readGeometry(next.items.find((candidate) => candidate.key === 'n2')!)).toEqual({ kind: 'line', x1: 0, y1: 100, x2: 300, y2: 100 })
    expect(nameOf(next.items.find((candidate) => candidate.key === 'n3')!)).toBe('r_caixa_1')
    // Entram depois do último controle, antes de htmltable.
    expect(next.items.map((candidate) => candidate.keyword).slice(-4)).toEqual(['text', 'line', 'rectangle', 'htmltable'])
    expect(() => createControl(tree, { templateKey: keyOf(tree, 'l_base'), band: 'detail', geometry: { kind: 'box', x: 0, y: 0, width: 1, height: 1 }, text: null }, 'n9')).toThrow(/incompatível/)
  })
})

describe('estrutura: comparação e texto esperado', () => {
  it('aceita as alterações suportadas e monta o texto a partir do original', () => {
    const tree = parse(LAYOUT_SRD)
    let next = patchItems(tree, [keyOf(tree, 't_a')], (target) => writeAttr(writeAttr(target, 'x', '"99"'), 'font.italic', '"1"'))
    next = removeItems(next, [keyOf(tree, 't_c')])
    next = duplicateControls(next, [keyOf(tree, 't_b')], minter(), 8, 8)
    const comparison = compareTrees(tree, next)
    if (!comparison.ok) throw new Error(comparison.reason)
    expect(comparison.report.values.map((diff) => [diff.name, diff.after])).toEqual([['x', '"99"']])
    expect(comparison.report.addedAttrs.map((attr) => attr.name)).toEqual(['font.italic'])
    expect(comparison.report.removedItems.map((change) => change.name)).toEqual(['t_c'])
    expect(comparison.report.addedItems.map((change) => change.name)).toEqual(['t_b_1'])
    expect(expectedText(LAYOUT_SRD, tree, next, comparison.report)).toBe(print(next))
  })

  it('recusa ordem trocada, estrutura removida, atributo fora do catálogo e nome repetido', () => {
    const tree = parse(LAYOUT_SRD)
    const swapped = { items: [tree.items[1], tree.items[0], ...tree.items.slice(2)], tail: tree.tail }
    expect(compareTrees(tree, swapped)).toMatchObject({ ok: false, reason: expect.stringMatching(/ordem/) })

    const withoutTable = { items: tree.items.filter((candidate) => candidate.keyword !== 'table'), tail: tree.tail }
    expect(compareTrees(tree, withoutTable)).toMatchObject({ ok: false, reason: expect.stringMatching(/não pode ser excluído/) })

    const target = item(tree, 't_a')
    const forced = patchItems(tree, [target.key], (current) => writeAttr(current, 'font.charset', '"0"', { allowInsert: true }))
    expect(compareTrees(tree, forced)).toMatchObject({ ok: false, reason: expect.stringMatching(/fora do catálogo/) })

    const copy = duplicateControls(tree, [keyOf(tree, 't_b')], minter(), 8, 8)
    const clash = patchItems(copy, ['n1'], (current) => writeAttr(current, 'name', 't_a'))
    expect(compareTrees(tree, clash)).toMatchObject({ ok: false, reason: expect.stringMatching(/nome repetido/) })
  })
})

describe('exportação com alterações estruturais', () => {
  it.each([
    ['UTF-16 LE com BOM e CRLF', utf16(LAYOUT_SRD, 'le')],
    ['UTF-8 sem BOM e LF', utf8(LAYOUT_SRD.replace(/\r\n/g, '\n'))],
  ])('%s: exporta, relê e preserva o resto byte a byte', (_label, bytes) => {
    const result = loaded(bytes)
    const tree = result.original.tree
    let next = patchItems(tree, [keyOf(tree, 't_a')], (target) => writeAttr(target, 'font.italic', '"1"'))
    next = removeItems(next, [keyOf(tree, 't_c')])
    next = duplicateControls(next, [keyOf(tree, 't_b')], minter(), 8, 8)
    next = createControl(next, { templateKey: keyOf(tree, 'r_caixa'), band: 'header', geometry: { kind: 'box', x: 5, y: 5, width: 30, height: 20 }, text: null }, 'n2')

    const exported = prepareExport(sourceOf(result), next)
    if (!exported.ok) throw new Error(exported.reason)
    expect(exported.report.changes).toBe(4)
    expect([...exported.bytes.slice(0, 30)]).toEqual([...bytes.slice(0, 30)])

    const again = loaded(exported.bytes)
    expect(again.decoding.lineEndings.kind).toBe(result.decoding.lineEndings.kind)
    const names = again.document.elements.map((element) => element.name)
    expect(names).toContain('t_b_1')
    expect(names).toContain('r_caixa_1')
    expect(names).not.toContain('t_c')
    const reread = again.document.elements.find((element) => element.name === 't_a')!
    expect(reread.attrs!.find((attr) => attr.name === 'font.italic')?.raw).toBe('"1"')
    // table e retrieve intactos.
    expect(again.original.text).toContain('retrieve="SELECT campo_a FROM tabela_ficticia" )')
  })
})
