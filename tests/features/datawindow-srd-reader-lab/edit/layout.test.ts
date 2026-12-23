import { describe, expect, it } from 'vitest'
import { align, clampDelta, distribute, equalize, layoutProblem, moveAll, placedOf, resizeAll, type Placed } from '@/features/datawindow-srd-reader-lab/edit/layout'
import { loadSrd } from '@/features/datawindow-srd-reader-lab/read/load'
import { LAYOUT_SRD, utf8 } from '../fixtures'

const box = (id: string, x: number, y: number, width: number, height: number, band = 'detail'): Placed => ({
  id,
  band,
  geometry: { kind: 'box', x, y, width, height },
})

describe('arranjo em unidades nativas', () => {
  const items = [box('a', 10, 4, 80, 16), box('b', 30, 30, 60, 16), box('c', 50, 70, 100, 20)]

  it('alinha pela referência sem mudar dimensões', () => {
    expect(Object.fromEntries(align(items, 'left', 'b'))).toEqual({
      a: { kind: 'box', x: 30, y: 4, width: 80, height: 16 },
      c: { kind: 'box', x: 30, y: 70, width: 100, height: 20 },
    })
    expect(align(items, 'right', 'c').get('a')).toEqual({ kind: 'box', x: 70, y: 4, width: 80, height: 16 })
    expect(align(items, 'bottom', 'a').get('c')).toEqual({ kind: 'box', x: 50, y: 0, width: 100, height: 20 })
    // Centro: inteiro arredondado; a referência não se move.
    expect(align(items, 'hcenter', 'c').get('b')).toEqual({ kind: 'box', x: 70, y: 30, width: 60, height: 16 })
    expect(align(items, 'vmiddle', 'a').get('c')).toEqual({ kind: 'box', x: 50, y: 2, width: 100, height: 20 })
    expect(align(items, 'top', 'a').has('a')).toBe(false)
  })

  it('alinha linhas pelo retângulo que as envolve, movendo os dois extremos', () => {
    const line: Placed = { id: 'l', band: 'detail', geometry: { kind: 'line', x1: 100, y1: 50, x2: 40, y2: 50 } }
    expect(align([box('a', 10, 4, 80, 16), line], 'left', 'a').get('l')).toEqual({ kind: 'line', x1: 70, y1: 50, x2: 10, y2: 50 })
  })

  it('distribui com espaços iguais, mantendo o primeiro e o último', () => {
    const result = distribute([box('a', 0, 4, 10, 16), box('b', 0, 60, 10, 16), box('c', 0, 30, 10, 16), box('d', 0, 70, 10, 20)], 'vertical')
    // Limites 4..90, ocupado 68, espaço (86 - 68) / 3 = 6.
    expect(result.get('c')).toEqual({ kind: 'box', x: 0, y: 26, width: 10, height: 16 })
    expect(result.get('b')).toEqual({ kind: 'box', x: 0, y: 48, width: 10, height: 16 })
    expect(result.has('a')).toBe(false)
    expect(result.has('d')).toBe(false)
  })

  it('distribui sem acumular arredondamento', () => {
    const result = distribute([box('a', 0, 0, 10, 10), box('b', 20, 0, 10, 10), box('c', 21, 0, 10, 10), box('d', 100, 0, 10, 10)], 'horizontal')
    // Espaço (110 - 40) / 3 = 23,33: posições 0, 33, 67 (66,67 arredondado), 100.
    expect(result.get('b')).toMatchObject({ x: 33 })
    expect(result.get('c')).toMatchObject({ x: 67 })
  })

  it('iguala largura e altura à referência; linhas não entram', () => {
    expect(Object.fromEntries(equalize(items, 'width', 'c'))).toEqual({
      a: { kind: 'box', x: 10, y: 4, width: 100, height: 16 },
      b: { kind: 'box', x: 30, y: 30, width: 100, height: 16 },
    })
    expect(equalize(items, 'height', 'c').get('a')).toEqual({ kind: 'box', x: 10, y: 4, width: 80, height: 20 })
  })

  it('move em conjunto mantendo distâncias e limita o grupo à banda', () => {
    const moved = moveAll(items, 5, -2)
    expect(moved.get('a')).toMatchObject({ x: 15, y: 2 })
    expect(moved.get('c')).toMatchObject({ x: 55, y: 68 })
    expect(clampDelta(items, -50, -10, new Map([['detail', 120]]))).toEqual([-10, -4])
    const header = items.map((item) => ({ ...item, band: 'header' }))
    expect(clampDelta(header, 0, 500, new Map([['header', 120]]))).toEqual([0, 49])
  })

  it('a banda Detail não limita o movimento para baixo: ela cresce com o controle', () => {
    expect(clampDelta(items, 0, 500, new Map([['detail', 120]]))).toEqual([0, 500])
    expect(clampDelta(items, 0, -500, new Map([['detail', 120]]))).toEqual([0, -4])
  })

  it('redimensiona em conjunto pela mesma variação', () => {
    const resized = resizeAll(items, 'se', 4, -20)
    expect(resized.get('a')).toEqual({ kind: 'box', x: 10, y: 4, width: 84, height: 1 })
    expect(resized.get('c')).toEqual({ kind: 'box', x: 50, y: 70, width: 104, height: 1 })
    expect(resizeAll(items, 'w', 10, 0).get('b')).toEqual({ kind: 'box', x: 40, y: 30, width: 50, height: 16 })
  })

  it('explica por que a operação está indisponível', () => {
    const result = loadSrd({ name: 'x.srd', size: 1 }, utf8(LAYOUT_SRD))
    if (result.status !== 'loaded') throw new Error(result.status)
    const byName = (name: string) => result.document.elements.find((element) => element.name === name)!
    const detail = ['t_a', 't_b', 't_c'].map(byName)
    expect(layoutProblem('align', detail, placedOf(detail))).toBeNull()
    expect(layoutProblem('align', [byName('t_a')], placedOf([byName('t_a')]))).toMatch(/pelo menos 2/)
    expect(layoutProblem('distribute', detail.slice(0, 2), placedOf(detail.slice(0, 2)))).toMatch(/pelo menos 3/)
    const mixed = [byName('t_a'), byName('t_titulo')]
    expect(layoutProblem('align', mixed, placedOf(mixed))).toMatch(/bandas diferentes/)
    expect(layoutProblem('equalize', mixed, placedOf(mixed))).toBeNull()
    const withLine = [byName('t_titulo'), byName('l_base')]
    expect(layoutProblem('equalize', withLine, placedOf(withLine))).toMatch(/linhas/)
    const band = result.document.elements.find((element) => element.keyword === 'detail')!
    expect(layoutProblem('align', [band, byName('t_a')], placedOf([band, byName('t_a')]))).toMatch(/sem posição literal/)
  })
})
