import { describe, expect, it } from 'vitest'
import { fieldsOf } from '@/features/datawindow-srd-reader-lab/edit/properties'
import { loadSrd } from '@/features/datawindow-srd-reader-lab/read/load'
import { LAB_SRD, utf8 } from '../fixtures'

function document(text = LAB_SRD) {
  const result = loadSrd({ name: 'd.srd', size: 1 }, utf8(text))
  if (result.status !== 'loaded') throw new Error(result.status)
  return result.document
}

function editors(name: string, text?: string) {
  const element = document(text).elements.find((candidate) => candidate.name === name || candidate.keyword === name)!
  return Object.fromEntries(fieldsOf(element).map((field) => [field.name, field.editor.kind]))
}

describe('catálogo de propriedades e matriz de suporte', () => {
  it('Text: geometria inteira, texto longo, indicador de visibilidade; identidade e banda protegidas', () => {
    expect(editors('t_nome')).toMatchObject({
      x: 'integer',
      y: 'integer',
      width: 'integer',
      height: 'integer',
      text: 'longtext',
      alignment: 'integer',
      color: 'integer',
      visible: 'switch',
      name: 'readonly',
      band: 'readonly',
    })
  })

  it('Compute: expressão como texto; valor com ~t vira valor padrão + expressão', () => {
    expect(editors('c_total')).toMatchObject({ expression: 'expression', x: 'integer' })
    expect(editors('t_dinamico')).toMatchObject({ x: 'conditional' })
  })

  it('Column: id nunca é editado (RN-02); linha: x1..y2', () => {
    expect(editors('column')).toMatchObject({ id: 'readonly', x: 'integer' })
    expect(editors('l_sep')).toMatchObject({ x1: 'integer', y1: 'integer', x2: 'integer', y2: 'integer', 'pen.style': 'integer' })
  })

  it('atributo fora do catálogo: valor bruto; composto e $$HEX$$: somente leitura', () => {
    const text = 'detail(height=20 )\ntext(band=detail x="1" y="1" width="1" height="1" tag="livre" format=("a","b") font.face="$$HEX2$$41004200$$ENDHEX$$" name=t_x )'
    expect(editors('t_x', text)).toMatchObject({ tag: 'raw', format: 'readonly', 'font.face': 'readonly' })
  })

  it('tipos sem edição segura ficam somente leitura', () => {
    for (const name of ['table', 'r_sub', 'g_camada', 'htmltable', 'datawindow']) {
      expect(Object.values(editors(name)).every((kind) => kind === 'readonly')).toBe(true)
    }
  })

  it('bandas: altura e cor; grupo: alturas do header e do trailer, quebra protegida', () => {
    expect(editors('header')).toMatchObject({ height: 'integer', color: 'integer' })
    expect(editors('group')).toMatchObject({ 'header.height': 'integer', 'trailer.height': 'integer', level: 'readonly', by: 'readonly' })
  })
})
