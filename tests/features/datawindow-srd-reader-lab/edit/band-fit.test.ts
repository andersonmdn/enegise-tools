import { describe, expect, it } from 'vitest'
import { parse, print } from '@/features/datawindow-editor/syntax'
import { bottomOf, detailFitMargin, fitDetailBand, grownHeight } from '@/features/datawindow-srd-reader-lab/edit/band-fit'
import { attrIndexOf, patchItems, readGeometry, setAttrAt, writeGeometry } from '@/features/datawindow-srd-reader-lab/edit/structure'
import { unitScale } from '@/features/datawindow-srd-reader-lab/rendering/units'
import type { Geometry } from '@/features/datawindow-srd-reader-lab/model/types'
import { LAYOUT_SRD, LAYOUT_SRD_LINES } from '../fixtures'

const keyOf = (tree: ReturnType<typeof parse>, name: string) => tree.items.find((item) => print({ items: [item], tail: '' }).includes(` name=${name} `))!.key
const move = (tree: ReturnType<typeof parse>, name: string, geometry: Geometry) => {
  const key = keyOf(tree, name)
  return patchItems(tree, [key], (item) => writeGeometry(item, geometry))
}
const detailLine = (tree: ReturnType<typeof parse>) => print(tree).split('\r\n').find((line) => line.startsWith('detail('))

describe('crescimento automático do Detail (regra pura)', () => {
  const tree = parse(LAYOUT_SRD)

  it('usa a base de box e o maior Y de linha', () => {
    expect(bottomOf({ kind: 'box', x: 0, y: 10, width: 5, height: 30 })).toBe(40)
    expect(bottomOf({ kind: 'line', x1: 0, y1: 50, x2: 10, y2: 12 })).toBe(50)
    expect(grownHeight(100, [80, 90], 4)).toBe(100)
    expect(grownHeight(100, [80, 130], 4)).toBe(134)
  })

  it('margem convertida pela camada de unidades, nunca menor que 1 unidade', () => {
    expect(detailFitMargin(unitScale('1'))).toBe(4)
    // PBU de referência: 4 px ≈ 16 PBU no eixo Y.
    expect(detailFitMargin(unitScale('0'))).toBeGreaterThan(4)
    expect(detailFitMargin(unitScale('2'))).toBe(42)
  })

  it('cresce até o controle movido mais a margem, só na altura do Detail', () => {
    const after = move(tree, 't_c', { kind: 'box', x: 50, y: 190, width: 100, height: 30 })
    const fit = fitDetailBand(tree, after, 4)
    expect(fit).toMatchObject({ status: 'grown', from: 120, to: 224 })
    expect(detailLine(fit.tree)).toBe('detail(height=224 color="536870912" )')
    // Só a linha do Detail e a do controle mudaram.
    const changed = print(fit.tree).split('\r\n').filter((line, index) => line !== LAYOUT_SRD_LINES[index])
    expect(changed).toHaveLength(2)
  })

  it('considera todos os controles da banda, não só o movido', () => {
    // r_caixa já passa do fim (y 10 + 300); mover t_a para 150 faz a banda acomodar os dois.
    const tall = move(tree, 'r_caixa', { kind: 'box', x: 300, y: 10, width: 60, height: 300 })
    const after = move(tall, 't_a', { kind: 'box', x: 10, y: 150, width: 80, height: 16 })
    expect(fitDetailBand(tall, after, 4)).toMatchObject({ status: 'grown', to: 314 })
  })

  it('linha: usa os dois pontos', () => {
    const withLine = parse(LAYOUT_SRD.replace('line(band=header', 'line(band=detail'))
    const after = move(withLine, 'l_base', { kind: 'line', x1: 0, y1: 20, x2: 400, y2: 160 })
    expect(fitDetailBand(withLine, after, 4)).toMatchObject({ status: 'grown', to: 164 })
  })

  it('não reduz ao subir nem mexe quando nada passa do fim', () => {
    const grown = fitDetailBand(tree, move(tree, 't_c', { kind: 'box', x: 50, y: 190, width: 100, height: 30 }), 4).tree
    const up = move(grown, 't_c', { kind: 'box', x: 50, y: 10, width: 100, height: 30 })
    expect(fitDetailBand(grown, up, 4)).toMatchObject({ status: 'unchanged' })
    expect(detailLine(fitDetailBand(grown, up, 4).tree)).toBe('detail(height=224 color="536870912" )')
  })

  it('respeita a altura editada na própria banda e não toca outras bandas', () => {
    const detailKey = tree.items.find((item) => item.keyword === 'detail')!.key
    const shrunk = patchItems(tree, [detailKey], (item) => setAttrAt(item, attrIndexOf(item, 'height'), 'height', '60'))
    expect(fitDetailBand(tree, shrunk, 4)).toMatchObject({ status: 'unchanged' })
    // Controle do header abaixo do fim do header: o header não cresce.
    const header = move(tree, 't_titulo', { kind: 'box', x: 10, y: 100, width: 120, height: 16 })
    expect(fitDetailBand(tree, header, 4)).toMatchObject({ status: 'unchanged' })
  })

  it('altura por expressão: não sobrescreve e avisa', () => {
    const dynamic = parse(LAYOUT_SRD.replace('detail(height=120 ', 'detail(height="120~tif( 1=1, 120, 80 )" '))
    const after = move(dynamic, 't_c', { kind: 'box', x: 50, y: 190, width: 100, height: 30 })
    const fit = fitDetailBand(dynamic, after, 4)
    expect(fit.status).toBe('not-literal')
    expect(fit.tree).toBe(after)
    // Dentro da extensão desenhada (até o controle mais baixo), nada a avisar.
    const inside = move(dynamic, 't_a', { kind: 'box', x: 10, y: 40, width: 80, height: 16 })
    expect(fitDetailBand(dynamic, inside, 4).status).toBe('unchanged')
  })

  it('altura entre aspas mantém as aspas', () => {
    const quoted = parse(LAYOUT_SRD.replace('detail(height=120 ', 'detail(height="120" '))
    const after = move(quoted, 't_c', { kind: 'box', x: 50, y: 190, width: 100, height: 30 })
    expect(detailLine(fitDetailBand(quoted, after, 4).tree)).toBe('detail(height="224" color="536870912" )')
  })

  it('elemento sem geometria literal não entra na conta', () => {
    const odd = parse(LAYOUT_SRD.replace('x="200" y="4" height="16"', 'x="200" y="4~tif(1=1,4,900)" height="16"'))
    const key = keyOf(odd, 'campo_a')
    expect(readGeometry(odd.items.find((item) => item.key === key)!)).toBeNull()
    const after = move(odd, 't_c', { kind: 'box', x: 50, y: 100, width: 100, height: 30 })
    expect(fitDetailBand(odd, after, 4)).toMatchObject({ status: 'grown', to: 134 })
  })
})
