import { describe, expect, it } from 'vitest'
import { imageFileName } from '@/features/datawindow-srd-reader-lab/edit/download'
import { inlineClone, MAX_CANVAS_AREA, MAX_CANVAS_SIDE, snapshotSize, snapshotSvg } from '@/features/datawindow-srd-reader-lab/rendering/snapshot'

describe('tamanho da imagem', () => {
  it('usa a escala pedida quando cabe', () => {
    expect(snapshotSize(800, 600, 2)).toEqual({ width: 800, height: 600, ratio: 2, reduced: false })
  })

  it('reduz a escala para caber no lado e na área máximos do canvas', () => {
    const tall = snapshotSize(1000, 20000, 2)
    expect(tall.reduced).toBe(true)
    expect(tall.height * tall.ratio).toBeLessThanOrEqual(MAX_CANVAS_SIDE)
    const big = snapshotSize(9000, 9000, 1)
    expect(big.width * big.ratio * big.height * big.ratio).toBeLessThanOrEqual(MAX_CANVAS_AREA + 1)
  })
})

describe('cópia da folha para a imagem', () => {
  it('embute estilos, descarta classes, identificadores e atributos de dados, e mantém o texto', () => {
    const host = document.createElement('div')
    host.innerHTML = '<div class="absolute" id="x" data-element-id="e1" aria-label="rótulo" style="color: rgb(255, 0, 0)"><span>Texto &lt;b&gt;</span></div>'
    document.body.append(host)
    const clone = inlineClone(host.firstElementChild!) as HTMLElement
    expect(clone.getAttributeNames()).toEqual(['style'])
    expect(clone.getAttribute('style')).toContain('color:rgb(255, 0, 0)')
    expect(clone.textContent).toBe('Texto <b>')
    host.remove()
  })

  it('leva as propriedades de layout das faces de estilo de edição (gap, grade, encolhimento, âncora à direita)', () => {
    const host = document.createElement('div')
    host.innerHTML = '<span style="display: grid; gap: 6px; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start"><span style="position: absolute; right: 0px; bottom: 0px; flex-shrink: 0"></span></span>'
    document.body.append(host)
    const clone = inlineClone(host.firstElementChild!) as HTMLElement
    const style = clone.getAttribute('style')!
    expect(style).toContain('gap:6px')
    // grid-template-columns também está na lista, mas o jsdom não o calcula em getComputedStyle.
    const inner = (clone.firstElementChild as HTMLElement).getAttribute('style')!
    expect(inner).toContain('right:0px')
    expect(inner).toContain('bottom:0px')
    expect(inner).toContain('flex-shrink:0')
    host.remove()
  })

  it('não leva estilos com url() para a imagem', () => {
    const host = document.createElement('div')
    host.style.backgroundImage = 'url("https://exemplo.invalid/a.png")'
    document.body.append(host)
    expect(inlineClone(host).getAttribute('style')).not.toMatch(/url\(/)
    host.remove()
  })

  it('o SVG é autocontido e o texto vai escapado', () => {
    const host = document.createElement('div')
    host.textContent = '<script>alert(1)</script>'
    document.body.append(host)
    const svg = snapshotSvg(host, 100, 50)
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="50"><foreignObject')).toBe(true)
    expect(svg).not.toContain('<script>')
    expect(svg).toContain('&lt;script&gt;')
    host.remove()
  })
})

describe('nome do arquivo da imagem', () => {
  it('usa só o nome-base, com caracteres simples e sufixo fixo', () => {
    expect(imageFileName('d_pedidos_ficticio.srd', 'png')).toBe('d_pedidos_ficticio_visualizacao.png')
    expect(imageFileName('C:\\pasta\\Relatório Ação.SRD', 'png')).toBe('Relatorio_Acao_visualizacao.png')
    expect(imageFileName('.srd', 'png')).toBe('datawindow_visualizacao.png')
  })
})
