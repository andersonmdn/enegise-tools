import { describe, expect, it } from 'vitest'
import { parse, print, type SrdTree } from '@/features/datawindow-editor/syntax'
import { prepareExport } from '@/features/datawindow-srd-reader-lab/edit/export'
import {
  attrRaw,
  columnCreationProblem,
  compareTrees,
  createControl,
  insertItems,
  nameOf,
  writeAttr,
  type NewControl,
} from '@/features/datawindow-srd-reader-lab/edit/structure'
import { CREATABLE, inheritedToReview, pickTemplate } from '@/features/datawindow-srd-reader-lab/edit/templates'
import { dataFields } from '@/features/datawindow-srd-reader-lab/model/fields'
import { adaptTree } from '@/features/datawindow-srd-reader-lab/model/adapt'
import { countLineEndings } from '@/features/datawindow-srd-reader-lab/read/decode'
import { STRUCTURE_SRD, STRUCTURE_TABLE } from '../fixtures'

const tree = parse(STRUCTURE_SRD)
const document = adaptTree(tree, STRUCTURE_SRD)
const keyOf = (source: SrdTree, name: string) => source.items.find((item) => nameOf(item) === name)!.key
const box = (x: number, y: number) => ({ kind: 'box' as const, x, y, width: 90, height: 16 })

function create(spec: Partial<NewControl> & { templateKey: string }, source: SrdTree = tree): SrdTree {
  return createControl(source, { band: 'detail', geometry: box(20, 70), text: null, ...spec }, 'n1')
}

function exportOf(working: SrdTree) {
  return prepareExport({ text: STRUCTURE_SRD, tree, encoding: 'utf-16le', bom: true, lineEndings: countLineEndings(STRUCTURE_SRD) }, working)
}

describe('campos da fonte de dados', () => {
  it('lista os campos de table(...) com tipo e objetos visuais', () => {
    const fields = dataFields(document)
    expect(fields.map((field) => [field.index, field.name, field.type, field.usages.length])).toEqual([
      [1, 'nome_ficticio', 'char(20)', 1],
      [2, 'quantidade', 'long', 1],
      [3, 'valor', 'decimal(2)', 0],
      [4, 'data_ref', 'date', 0],
    ])
  })
})

describe('modelos de criação', () => {
  it('Column: só modelo com estilo edit; editmask e expressões ficam de fora', () => {
    const pick = pickTemplate(document.elements, 'column')
    expect(pick.ok && pick.source === 'document' && pick.element.name).toBe('nome_ficticio')
    // Text com ~t (t_aviso) não é modelo; o primeiro limpo é usado.
    const text = pickTemplate(document.elements, 'text')
    expect(text.ok && text.source === 'document' && text.element.name).toBe('nome_ficticio_t')
  })

  it('Line e Rectangle, sem modelo neste documento, caem no modelo sintético com o motivo (etapa 7)', () => {
    const picks = CREATABLE.map((def) => [def.kind, pickTemplate(document.elements, def.kind)] as const)
    expect(picks.filter(([, pick]) => !pick.ok)).toEqual([])
    expect(picks.filter(([, pick]) => pick.ok && pick.source === 'synthetic').map(([kind]) => kind)).toEqual(['line', 'rectangle'])
    const line = pickTemplate(document.elements, 'line')
    expect(line.ok && line.source === 'synthetic' && line.fallback).toMatch(/não tem um Line/)
  })

  it('sem Column de estilo simples, a criação de Column fica indisponível', () => {
    const masked = STRUCTURE_SRD.replace('edit.limit=20 edit.case=any edit.autoselect=yes', 'editmask.mask="XXX"')
    const pick = pickTemplate(adaptTree(parse(masked), masked).elements, 'column')
    expect(!pick.ok && pick.reason).toMatch(/estilo de edição simples/)
  })
})

describe('inserir Column ligada a um campo existente', () => {
  const template = keyOf(tree, 'nome_ficticio')

  it('cria só o objeto visual, com id e nome do campo; table(...) fica intacta e a exportação confere', () => {
    const working = create({ templateKey: template, fieldIndex: 3 })
    const added = working.items.find((item) => item.key === 'n1')!
    expect(attrRaw(added, 'id')).toBe('3')
    expect(nameOf(added)).toBe('valor')
    expect(attrRaw(added, 'band')).toBe('detail')
    expect(attrRaw(added, 'x')).toBe('"20"')
    // Atributos do modelo copiados como estão (para revisão), sem expressões.
    expect(attrRaw(added, 'format')).toBe('"[general]"')
    expect(inheritedToReview(adaptTree(working, print(working)).elements.find((element) => element.id === 'n1')!)).toEqual(
      expect.arrayContaining(['format', 'tabsequence', 'edit.limit', 'edit.case']),
    )
    const result = exportOf(working)
    expect(result.ok).toBe(true)
    const text = print(working)
    expect(text).toContain(STRUCTURE_TABLE)
    expect(result.ok && result.report.structure.addedItems).toMatchObject([{ keyword: 'column', name: 'valor' }])
    // Reimportação: a Column nova está ligada ao campo 3.
    const reread = adaptTree(parse(text), text)
    expect(dataFields(reread)[2].usages).toHaveLength(1)
  })

  it('campo já representado ganha outro objeto com nome <campo>_N; nome em uso também; campo inexistente é recusado', () => {
    // Etapa 7: um segundo objeto visual para o mesmo campo (COLUMN_REPEAT_EXAMPLE).
    expect(columnCreationProblem(tree, 1)).toBeNull()
    expect(columnCreationProblem(tree, 9)).toMatch(/inexistente/)
    const repeated = create({ templateKey: template, fieldIndex: 1 })
    const second = repeated.items.find((item) => item.key === 'n1')!
    expect([attrRaw(second, 'id'), nameOf(second)]).toEqual(['1', 'nome_ficticio_1'])
    expect(exportOf(repeated).ok).toBe(true)
    const clash = insertItems(tree, keyOf(tree, 'c_dobro'), [
      { ...tree.items.find((item) => item.key === keyOf(tree, 'c_dobro'))!, key: 'x9', lead: '\r\n' },
    ])
    const renamed = { items: clash.items.map((item) => (item.key === 'x9' ? writeAttr(item, 'name', 'valor') : item)), tail: clash.tail }
    expect(columnCreationProblem(renamed, 3)).toBeNull()
    expect(nameOf(create({ templateKey: template, fieldIndex: 3 }, renamed).items.find((item) => item.key === 'n1')!)).toBe('valor_1')
    expect(() => create({ templateKey: template })).toThrow(/precisa de um campo/)
    expect(() => create({ templateKey: keyOf(tree, 'nome_ficticio_t'), fieldIndex: 3 })).toThrow(/só Column/)
  })

  it('a exportação recusa Column nova com campo inexistente ou nome que não é do campo', () => {
    const working = create({ templateKey: template, fieldIndex: 3 })
    const tamper = (change: (raw: string) => [string, string]) => {
      const items = working.items.map((item) => {
        if (item.key !== 'n1') return item
        const [name, raw] = change('')
        return writeAttr(item, name, raw)
      })
      return compareTrees(tree, { items, tail: working.tail })
    }
    // id de outro campo com o nome deste: o nome não é do campo apontado.
    expect(tamper(() => ['id', '1'])).toMatchObject({ ok: false, reason: expect.stringMatching(/nem <campo>_N/) })
    expect(tamper(() => ['id', '9'])).toMatchObject({ ok: false, reason: expect.stringMatching(/sem campo existente/) })
    expect(tamper(() => ['name', 'outro'])).toMatchObject({ ok: false, reason: expect.stringMatching(/nem <campo>_N/) })
    expect(tamper(() => ['name', 'valor_x'])).toMatchObject({ ok: false })
    expect(tamper(() => ['name', 'valor_2'])).toMatchObject({ ok: true })
  })
})

describe('criar Compute', () => {
  const template = keyOf(tree, 'c_total')

  it('grava a expressão informada como texto, com escapes, sem avaliar; a do modelo não é copiada', () => {
    const working = create({ templateKey: template, band: 'summary', expression: 'if(valor > 0, "sim", "não")' })
    const added = working.items.find((item) => item.key === 'n1')!
    expect(attrRaw(added, 'expression')).toBe('"if(valor > 0, ~"sim~", ~"não~")"')
    expect(nameOf(added)).toBe('c_total_1')
    const result = exportOf(working)
    expect(result.ok).toBe(true)
    const reread = parse(print(working))
    expect(attrRaw(reread.items.find((item) => nameOf(item) === 'c_total_1')!, 'expression')).toBe('"if(valor > 0, ~"sim~", ~"não~")"')
  })

  it('recusa expressão vazia e expressão em outro tipo', () => {
    expect(() => create({ templateKey: template, expression: '   ' })).toThrow(/informe a expressão/)
    expect(() => create({ templateKey: template })).toThrow(/informe a expressão/)
    expect(() => create({ templateKey: keyOf(tree, 'nome_ficticio_t'), expression: '1' })).toThrow(/só Compute/)
  })
})

describe('criar controles adicionais', () => {
  it.each([
    ['b_ok', 'b_ok_1', 'Botão'],
    ['gb_dados', 'gb_dados_1', 'Grupo'],
    ['e_marca', 'e_marca_1', null],
    ['rr_caixa', 'rr_caixa_1', null],
    ['p_logo', 'p_logo_1', null],
  ])('%s vira modelo de %s, exportável', (source, expected, text) => {
    const working = create({ templateKey: keyOf(tree, source), text })
    const added = working.items.find((item) => item.key === 'n1')!
    expect(nameOf(added)).toBe(expected)
    if (text) expect(attrRaw(added, 'text')).toBe(`"${text}"`)
    expect(exportOf(working).ok).toBe(true)
  })
})
