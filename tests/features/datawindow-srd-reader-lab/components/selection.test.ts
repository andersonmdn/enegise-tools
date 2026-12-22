import { describe, expect, it } from 'vitest'
import { areaSelection, EMPTY_SELECTION, liveSelection, nextSelection, single } from '@/features/datawindow-srd-reader-lab/components/selection'

const order = ['a', 'b', 'c', 'd', 'e']

describe('seleção múltipla', () => {
  it('clique substitui; Ctrl acrescenta e retira; a referência acompanha o último', () => {
    let selection = nextSelection(EMPTY_SELECTION, 'b', 'replace', order)
    expect(selection).toEqual(single('b'))
    selection = nextSelection(selection, 'd', 'toggle', order)
    expect(selection).toEqual({ ids: ['b', 'd'], primary: 'd', anchor: 'd' })
    selection = nextSelection(selection, 'd', 'toggle', order)
    expect(selection).toEqual({ ids: ['b'], primary: 'b', anchor: 'b' })
  })

  it('Shift seleciona o intervalo na ordem de navegação, a partir da âncora', () => {
    const selection = nextSelection(single('b'), 'e', 'range', order)
    expect(selection).toEqual({ ids: ['b', 'c', 'd', 'e'], primary: 'e', anchor: 'b' })
    expect(nextSelection(selection, 'a', 'range', order).ids).toEqual(['a', 'b'])
    // Fora da ordem (banda, instrução sem desenho): vira clique simples.
    expect(nextSelection(single('b'), 'x', 'range', order)).toEqual(single('x'))
  })

  it('área substitui ou acrescenta', () => {
    expect(areaSelection(single('a'), ['c', 'd'], false)).toEqual({ ids: ['c', 'd'], primary: 'c', anchor: 'c' })
    expect(areaSelection(single('a'), ['a', 'c'], true)).toEqual({ ids: ['a', 'c'], primary: 'a', anchor: 'a' })
    expect(areaSelection(single('a'), [], false)).toEqual(EMPTY_SELECTION)
  })

  it('elementos excluídos saem da seleção e a referência passa a um vivo', () => {
    const selection = { ids: ['a', 'b', 'c'], primary: 'c', anchor: 'c' }
    expect(liveSelection(selection, (id) => id !== 'c')).toEqual({ ids: ['a', 'b'], primary: 'b', anchor: 'b' })
    expect(liveSelection(selection, () => true)).toBe(selection)
  })
})
