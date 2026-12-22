import { describe, expect, it } from 'vitest'
import { absentFieldsOf, batchFieldsOf, CATALOG, encodeBatch, isInsertable } from '@/features/datawindow-srd-reader-lab/edit/properties'
import { loadSrd } from '@/features/datawindow-srd-reader-lab/read/load'
import { LAYOUT_SRD, utf8 } from '../fixtures'

function document() {
  const result = loadSrd({ name: 'x.srd', size: 1 }, utf8(LAYOUT_SRD))
  if (result.status !== 'loaded') throw new Error(result.status)
  return result.document
}

const byName = (name: string) => document().elements.find((element) => element.name === name)!

describe('catálogo de inclusão e edição em lote', () => {
  it('só inclui atributos documentados em Text, Column e Compute', () => {
    expect(isInsertable('text', 'font.italic')).toBe(true)
    expect(isInsertable('column', 'FONT.UNDERLINE')).toBe(true)
    expect(isInsertable('compute', 'background.color')).toBe(true)
    expect(isInsertable('rectangle', 'font.italic')).toBe(false)
    expect(isInsertable('text', 'font.charset')).toBe(false)
    expect(isInsertable('text', 'x')).toBe(false)
    expect(isInsertable('text', 'pen.width')).toBe(false)
    // Toda entrada incluível também é editável nesses tipos.
    for (const entry of CATALOG) expect(entry.insertable.every((kind) => entry.kinds.includes(kind))).toBe(true)
  })

  it('lista as propriedades ausentes que podem ser incluídas', () => {
    expect(absentFieldsOf(byName('t_a')).map((entry) => entry.name)).toEqual(['font.italic', 'font.underline', 'font.strikethrough', 'background.color'])
    expect(absentFieldsOf(byName('t_c')).map((entry) => entry.name)).not.toContain('font.italic')
    expect(absentFieldsOf(byName('r_caixa'))).toEqual([])
  })

  it('mostra valores mistos, valor comum e ausência em parte da seleção', () => {
    const { fields, reason } = batchFieldsOf(['t_a', 't_b', 't_c'].map(byName))
    expect(reason).toBeNull()
    const field = (name: string) => fields.find((candidate) => candidate.entry.name === name)!
    expect(field('font.height')).toMatchObject({ mixed: true, common: null, blocked: null })
    expect(field('font.weight')).toMatchObject({ mixed: true })
    expect(field('font.face')).toMatchObject({ mixed: false, common: 'Arial' })
    expect(field('font.italic')).toMatchObject({ mixed: true, absentCount: 2, blocked: null })
    expect(field('x')).toMatchObject({ mixed: true })
    // Atributos de linha ou de forma não aparecem para Text.
    expect(fields.some((candidate) => candidate.entry.name === 'x1' || candidate.entry.name === 'brush.color')).toBe(false)
  })

  it('cruza tipos: Text com Rectangle só mostra o que é comum aos dois', () => {
    const { fields } = batchFieldsOf([byName('t_a'), byName('r_caixa')])
    expect(fields.map((field) => field.entry.name)).toEqual(['x', 'y', 'width', 'height', 'visible'])
    const { fields: lines } = batchFieldsOf([byName('t_titulo'), byName('l_base')])
    expect(lines.map((field) => field.entry.name)).toEqual(['visible'])
  })

  it('explica quando não há nada em comum ou a seleção tem elementos que não são controles', () => {
    const band = document().elements.find((element) => element.keyword === 'detail')!
    expect(batchFieldsOf([band, byName('t_a')]).reason).toMatch(/não são controles/)
  })

  it('codifica mantendo a forma de cada valor e inclui entre aspas onde falta', () => {
    const height = CATALOG.find((entry) => entry.name === 'font.height')!
    expect(encodeBatch(height, '-12', '-10')).toEqual({ ok: true, raw: '-12' })
    expect(encodeBatch(height, '-12', '"-10"')).toEqual({ ok: true, raw: '"-12"' })
    expect(encodeBatch(height, '-12', null)).toEqual({ ok: true, raw: '"-12"' })
    expect(encodeBatch(height, '1.5', '"-10"')).toMatchObject({ ok: false })
    const italic = CATALOG.find((entry) => entry.name === 'font.italic')!
    expect(encodeBatch(italic, '1', null)).toEqual({ ok: true, raw: '"1"' })
  })
})
