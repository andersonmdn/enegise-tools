import { describe, expect, it } from 'vitest'
import { CANVAS_MIN, DEFAULT_PANEL_WIDTHS, PANEL_MIN, panelBounds } from '@/features/datawindow-srd-reader-lab/components/panel-widths'

const BOTH = { tree: true, details: true }

describe('panelBounds', () => {
  it('mantém as larguras iniciais numa área ampla', () => {
    const bounds = panelBounds(1400, DEFAULT_PANEL_WIDTHS, BOTH)
    expect(bounds.tree.width).toBe(256)
    expect(bounds.details.width).toBe(320)
    expect(bounds.tree.min).toBe(PANEL_MIN.tree)
    expect(bounds.details.min).toBe(PANEL_MIN.details)
  })

  it('o máximo de cada lateral respeita a fração da área e o desenho com a outra na largura atual', () => {
    const bounds = panelBounds(1400, DEFAULT_PANEL_WIDTHS, BOTH)
    expect(bounds.tree.max).toBe(Math.min(Math.floor(1400 * 0.4), 1400 - CANVAS_MIN - 320))
    expect(bounds.details.max).toBe(Math.min(Math.floor(1400 * 0.45), 1400 - CANVAS_MIN - 256))
  })

  it('nunca deixa as duas laterais tirarem do desenho o seu mínimo', () => {
    for (const workspace of [1168, 1300, 1600, 2400]) {
      const bounds = panelBounds(workspace, { tree: 5000, details: 5000 }, BOTH)
      expect(workspace - bounds.tree.width - bounds.details.width).toBeGreaterThanOrEqual(CANVAS_MIN)
      expect(bounds.tree.width).toBeGreaterThanOrEqual(PANEL_MIN.tree)
      expect(bounds.details.width).toBeGreaterThanOrEqual(PANEL_MIN.details)
    }
  })

  it('pedido abaixo do mínimo fica no mínimo', () => {
    const bounds = panelBounds(1400, { tree: 10, details: 10 }, BOTH)
    expect(bounds.tree.width).toBe(PANEL_MIN.tree)
    expect(bounds.details.width).toBe(PANEL_MIN.details)
  })

  it('com uma lateral fechada, a outra pode usar o espaço dela', () => {
    // 1200 px: com a estrutura aberta (256), o desenho limita a direita a 1200 - 480 - 256 = 464.
    const open = panelBounds(1200, DEFAULT_PANEL_WIDTHS, BOTH)
    const alone = panelBounds(1200, DEFAULT_PANEL_WIDTHS, { tree: false, details: true })
    expect(open.details.max).toBe(464)
    expect(alone.details.max).toBe(Math.floor(1200 * 0.45))
  })

  it('janela estreitada: as duas cedem ao desenho e voltam ao tamanho pedido quando ela alarga', () => {
    const requested = { tree: 500, details: 600 }
    const narrow = panelBounds(1200, requested, BOTH)
    expect(narrow.tree.width + narrow.details.width).toBeLessThanOrEqual(1200 - CANVAS_MIN)
    const wide = panelBounds(2400, requested, BOTH)
    expect(wide.tree.width).toBe(500)
    expect(wide.details.width).toBe(600)
  })

  it('sem medição (0), usa as larguras pedidas', () => {
    const bounds = panelBounds(0, { tree: 300, details: 400 }, BOTH)
    expect(bounds.tree.width).toBe(300)
    expect(bounds.details.width).toBe(400)
  })
})
