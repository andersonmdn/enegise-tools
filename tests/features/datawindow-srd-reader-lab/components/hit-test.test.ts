import { describe, expect, it } from 'vitest'
import { GROUPBOX_EDGE_PX, onGroupBoxEdge, pickAt, type HitCandidate } from '@/features/datawindow-srd-reader-lab/components/canvas-model'

const box = (id: string, left: number, top: number, width: number, height: number, groupbox = false, titleBand = 0): HitCandidate => ({
  id,
  rect: { left, top, width, height },
  groupbox,
  titleBand,
})

/** GroupBox desenhado por último (por cima), cobrindo um campo e um texto. */
const scene = [box('campo', 20, 30, 80, 16), box('texto', 20, 60, 80, 16), box('grupo', 10, 10, 200, 100, true, 14)]

describe('hit testing do desenho', () => {
  it('o controle de dentro ganha do GroupBox de cima', () => {
    expect(pickAt(scene, 60, 38)).toBe('campo')
    expect(pickAt(scene, 60, 68)).toBe('texto')
  })

  it('borda e faixa do título selecionam o GroupBox', () => {
    expect(pickAt(scene, 10 + GROUPBOX_EDGE_PX - 1, 80)).toBe('grupo')
    expect(pickAt(scene, 209, 80)).toBe('grupo')
    expect(pickAt(scene, 150, 108)).toBe('grupo')
    expect(pickAt(scene, 150, 20)).toBe('grupo')
  })

  it('interior sem controle não seleciona nada (clique no fundo)', () => {
    expect(pickAt(scene, 150, 80)).toBeNull()
    expect(onGroupBoxEdge(scene[2], 150, 80)).toBe(false)
    expect(pickAt(scene, 400, 400)).toBeNull()
  })

  it('GroupBox dentro de outro: a borda do de dentro ganha do interior do de fora', () => {
    const nested = [box('fora', 0, 0, 300, 200, true, 14), box('dentro', 50, 50, 100, 80, true, 14)]
    expect(pickAt(nested, 52, 90)).toBe('dentro')
    expect(pickAt(nested, 100, 100)).toBeNull()
  })

  it('entre controles comuns sobrepostos, vale o de cima (último na ordem)', () => {
    expect(pickAt([box('a', 0, 0, 50, 50), box('b', 20, 20, 50, 50)], 30, 30)).toBe('b')
  })
})
