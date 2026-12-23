import { describe, expect, it } from 'vitest'
import type { ControlKind, LabElement } from '@/features/datawindow-srd-reader-lab/model/types'
import { readAttr } from '@/features/datawindow-srd-reader-lab/model/values'
import { editStyle, MAX_RADIO_OPTIONS, valueLabels } from '@/features/datawindow-srd-reader-lab/rendering/edit-style'

/** Column fictícia, só com os atributos (valores como no arquivo). */
function column(attrs: Record<string, string>, control: ControlKind = 'column'): LabElement {
  return {
    id: 'e1',
    keyword: control,
    category: 'control',
    name: 'campo_ficticio',
    line: 1,
    span: null,
    attrs: Object.entries(attrs).map(([name, raw]) => readAttr(name, raw)),
    rawText: null,
    control,
    band: 'detail',
    geometry: { kind: 'box', x: 0, y: 0, width: 10, height: 10 },
    notDrawnReason: null,
    caption: null,
    tableColumnId: null,
    children: [],
  }
}

describe('editStyle: estilo pela sintaxe do SRD, não pela aparência', () => {
  it.each([
    [{ 'edit.limit': '0', 'edit.case': 'any' }, 'edit'],
    [{ 'editmask.mask': '"##"' }, 'editmask'],
    [{ 'ddlb.limit': '0', 'ddlb.allowedit': 'no' }, 'ddlb'],
    [{ 'dddw.name': 'd_lista', 'dddw.displaycolumn': 'nome' }, 'dddw'],
    [{ 'checkbox.text': '"Ativo"', 'checkbox.on': '"S"' }, 'checkbox'],
    [{ 'radiobuttons.columns': '2' }, 'radiobuttons'],
  ])('%o → %s', (attrs, kind) => {
    expect(editStyle(column(attrs)).kind).toBe(kind)
  })

  it('sem prefixo de estilo, ou fora de Column: nenhum estilo', () => {
    expect(editStyle(column({ x: '1' })).kind).toBe('none')
    expect(editStyle(column({ 'checkbox.text': '"X"' }, 'text')).kind).toBe('none')
  })

  it('um estilo forte vence prefixos residuais de outro (ex.: edit.* deixado junto de dddw.*)', () => {
    expect(editStyle(column({ 'edit.limit': '0', 'dddw.name': 'd_lista' })).kind).toBe('dddw')
    expect(editStyle(column({ 'edit.limit': '0', 'checkbox.text': '"X"' })).kind).toBe('checkbox')
  })

  it('seta de lista só com useasborder=yes', () => {
    expect(editStyle(column({ 'ddlb.useasborder': 'yes' })).dropdownArrow).toBe(true)
    expect(editStyle(column({ 'dddw.useasborder': 'yes' })).dropdownArrow).toBe(true)
    expect(editStyle(column({ 'dddw.useasborder': 'no' })).dropdownArrow).toBe(false)
    expect(editStyle(column({ 'ddlb.limit': '0' })).dropdownArrow).toBe(false)
    // Expressão não é avaliada: não conta como "yes".
    expect(editStyle(column({ 'dddw.useasborder': '"yes~tif(1=1,1,0)"' })).dropdownArrow).toBe(false)
  })

  it('CheckBox: texto literal, texto à esquerda e relevo; expressão não vira texto', () => {
    expect(editStyle(column({ 'checkbox.text': '"Ativo"', 'checkbox.lefttext': 'yes', 'checkbox.threed': 'yes' })).checkbox).toEqual({ text: 'Ativo', leftText: true, threeD: true })
    expect(editStyle(column({ 'checkbox.on': '"S"' })).checkbox).toEqual({ text: null, leftText: false, threeD: false })
    expect(editStyle(column({ 'checkbox.text': '"A~tif(1=1,~"B~",~"C~")"' })).checkbox?.text).toBeNull()
  })

  it('RadioButtons: legendas da lista de códigos e número de colunas', () => {
    const style = editStyle(column({ 'radiobuttons.columns': '2', values: '"Sim~tS/Não~tN/"' }))
    expect(style.radio).toEqual({ options: ['Sim', 'Não'], columns: 2, leftText: false, threeD: false })
    expect(editStyle(column({ 'radiobuttons.columns': '0' })).radio).toMatchObject({ options: [], columns: 1 })
  })

  it('RadioButtons com valores exagerados não gera grade nem lista sem limite', () => {
    expect(editStyle(column({ 'radiobuttons.columns': '999999999', values: '"A~t1/B~t2/"' })).radio?.columns).toBe(2)
    const many = Array.from({ length: MAX_RADIO_OPTIONS + 10 }, (_, index) => `O${index}~t${index}`).join('/')
    expect(editStyle(column({ 'radiobuttons.columns': '1', values: `"${many}/"` })).radio?.options).toHaveLength(MAX_RADIO_OPTIONS)
  })
})

describe('valueLabels', () => {
  it('lê só as legendas, preservando escapes, e ignora lista ausente ou não literal', () => {
    expect(valueLabels(column({ values: '"Um~t1/Dois~t2/"' }))).toEqual(['Um', 'Dois'])
    expect(valueLabels(column({ values: '"A~~B~t1/"' }))).toEqual(['A~B'])
    expect(valueLabels(column({ values: '"Sem valor/Outro"' }))).toEqual(['Sem valor', 'Outro'])
    expect(valueLabels(column({}))).toEqual([])
    expect(valueLabels(column({ values: 'literal' }))).toEqual([])
  })
})
