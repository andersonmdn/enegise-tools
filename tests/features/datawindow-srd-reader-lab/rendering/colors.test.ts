import { describe, expect, it } from 'vitest'
import type { LabElement } from '@/features/datawindow-srd-reader-lab/model/types'
import { readAttr } from '@/features/datawindow-srd-reader-lab/model/values'
import {
  describeColor,
  REFERENCE_COLORS,
  resolveBackground,
  resolveColor,
  resolveColorNumber,
  resolvePaperColor,
  resolveTextColor,
  rgbToCss,
  SYSTEM_COLORS,
} from '@/features/datawindow-srd-reader-lab/rendering/colors'

/** Elemento mínimo, só com os atributos (valores como no arquivo). */
function element(attrs: Record<string, string>): LabElement {
  return {
    id: 'e1',
    keyword: 'text',
    category: 'control',
    name: 't_exemplo',
    line: 1,
    span: null,
    attrs: Object.entries(attrs).map(([name, raw]) => readAttr(name, raw)),
    rawText: null,
    control: 'text',
    band: 'detail',
    geometry: { kind: 'box', x: 0, y: 0, width: 10, height: 10 },
    notDrawnReason: null,
    caption: null,
    tableColumnId: null,
    children: [],
  }
}

describe('cores RGB (fórmula documentada: red + 256*green + 65536*blue)', () => {
  it.each([
    [0, '#000000'],
    [16777215, '#ffffff'],
    [255, '#ff0000'],
    [65280, '#00ff00'],
    [16711680, '#0000ff'],
    // Exemplo do Users Guide ("Specifying colors"): ciano = 16776960.
    [16776960, '#00ffff'],
    // Exemplos do Users Guide ("Background.Color", "Pen.Color"): cinza claro e 15790320.
    [12632256, '#c0c0c0'],
    [15790320, '#f0f0f0'],
    // Intermediárias: RGB(255,128,0) e RGB(128,0,128).
    [33023, '#ff8000'],
    [8388736, '#800080'],
  ])('%i → %s, documentada', (value, css) => {
    const color = resolveColorNumber(value)
    expect(color).toMatchObject({ representation: 'rgb', css, confidence: 'documented', dynamic: false })
    expect(rgbToCss(value)).toBe(css)
  })

  it('não usa a ordem do #rrggbb do CSS: o byte baixo é o vermelho', () => {
    expect(resolveColorNumber(0x0000ff).css).toBe('#ff0000')
    expect(resolveColorNumber(0xff0000).css).toBe('#0000ff')
  })
})

describe('cores do sistema e transparência (perfil de referência)', () => {
  it.each([
    [1073741824, '#ffffff', 'Fundo da janela'],
    [67108864, '#f0f0f0', 'Face de botão'],
    [33554432, '#000000', 'Texto da janela'],
    [268435456, '#ababab', 'Área de trabalho'],
    [134217728, '#c8c8c8', 'Barra de rolagem'],
  ])('%i é cor do sistema, desenhada pelo padrão do Windows 10/11', (value, css, label) => {
    const color = resolveColorNumber(value)
    expect(color).toMatchObject({ representation: 'system', css, confidence: 'reference' })
    expect(color.label).toContain(label)
    expect(color.reason).toMatch(/tema de quem executa/)
  })

  it('0x08 com bytes baixos não é a barra de rolagem: o valor observado no Painter vira vermelho, os demais ficam sem tradução', () => {
    expect(resolveColorNumber(134217857)).toMatchObject({ representation: 'system', css: '#ff0000', confidence: 'hypothesis' })
    expect(resolveColorNumber(134217857).reason).toMatch(/V-04/)
    expect(resolveColorNumber(0x08000005)).toMatchObject({ representation: 'unknown', css: null, confidence: 'fallback' })
  })

  it('cores 3D de referência medidas no Painter', () => {
    expect(REFERENCE_COLORS).toMatchObject({ highlight: '#ffffff', light: '#e3e3e3', shadow: '#a0a0a0', darkShadow: '#696969' })
  })

  it('não troca cores do sistema por um cinza único', () => {
    expect(new Set(SYSTEM_COLORS.map((item) => item.css)).size).toBe(SYSTEM_COLORS.length)
  })

  it('marcador do sistema com bytes baixos: a cor vem do marcador, e o painel avisa', () => {
    const color = resolveColorNumber(276856960) // 0x10808080
    expect(color).toMatchObject({ representation: 'system', css: '#ababab' })
    expect(color.reason).toMatch(/bytes baixos/)
  })

  it.each([553648127, 536870912])('%i é transparente: nada é pintado', (value) => {
    expect(resolveColorNumber(value)).toMatchObject({ representation: 'transparent', css: null, label: 'Transparente' })
  })

  it.each([-1, 0x01000000, 0x7fffffff + 1])('%i não é traduzido e não inventa cor', (value) => {
    expect(resolveColorNumber(value)).toMatchObject({ representation: 'unknown', css: null, confidence: 'fallback' })
  })
})

describe('atributos de cor', () => {
  it('lê o número com ou sem aspas e preserva o valor original', () => {
    expect(resolveColor(readAttr('color', '"255"'))).toMatchObject({ raw: '"255"', css: '#ff0000' })
    expect(resolveColor(readAttr('color', '255'))).toMatchObject({ raw: '255', css: '#ff0000' })
  })

  it('expressão: dinâmica, nunca avaliada, desenhada com o padrão declarado', () => {
    const color = resolveColor(readAttr('color', '"255~tif( 1 = 1, 16711680, 255 )"'))
    expect(color).toMatchObject({ representation: 'expression', dynamic: true, numeric: 255, css: '#ff0000' })
    expect(color.raw).toBe('"255~tif( 1 = 1, 16711680, 255 )"')
    expect(color.reason).toMatch(/não avaliada/)
  })

  it('expressão sem padrão numérico: sem cor, com motivo', () => {
    expect(resolveColor(readAttr('color', '"~tif( a > 0, 255, 0 )"'))).toMatchObject({ representation: 'expression', dynamic: true, css: null, confidence: 'fallback' })
  })

  it('ausente e não numérico ficam identificados', () => {
    expect(resolveColor(null)).toMatchObject({ representation: 'missing', css: null })
    expect(resolveColor(readAttr('color', 'red'))).toMatchObject({ representation: 'unknown', css: null })
  })

  it('cor do texto ausente usa preto, marcada como reserva', () => {
    expect(resolveTextColor(element({}))).toMatchObject({ css: '#000000', confidence: 'fallback' })
    expect(resolveTextColor(element({ color: '"33554432"' }))).toMatchObject({ css: '#000000', representation: 'system' })
  })

  it('fundo da folha: transparente ou ausente vira branco, com motivo', () => {
    expect(resolvePaperColor(element({ color: '553648127' })).css).toBe('#ffffff')
    expect(resolvePaperColor(null)).toMatchObject({ css: '#ffffff', confidence: 'fallback' })
    expect(resolvePaperColor(element({ color: '15780518' })).css).toBe('#a6caf0')
  })

  it('descreve para o painel sem jargão do SRD', () => {
    expect(describeColor(resolveColorNumber(33023))).toBe('RGB(255, 128, 0)')
    expect(describeColor(resolveColorNumber(67108864))).toMatch(/Face de botão/)
    expect(describeColor(resolveColor(readAttr('color', '"255~tif(x, 1, 2)"')))).toBe('dinâmica · RGB(255, 0, 0)')
  })
})

describe('fundo: background.mode e background.color', () => {
  it('modo 1 é transparente e a cor é ignorada (documentado)', () => {
    const background = resolveBackground(element({ 'background.mode': '"1"', 'background.color': '"65535"' }))
    expect(background).toMatchObject({ mode: 'transparent', css: null })
  })

  it('modo 0 é opaco', () => {
    expect(resolveBackground(element({ 'background.mode': '"0"', 'background.color': '"65535"' }))).toMatchObject({ mode: 'opaque', css: '#ffff00', reason: null })
  })

  it('modo 2 é opaco por hipótese (Windows GDI), marcada', () => {
    const background = resolveBackground(element({ 'background.mode': '"2"', 'background.color': '"65535"' }))
    expect(background).toMatchObject({ mode: 'opaque', css: '#ffff00' })
    expect(background.reason).toMatch(/hipótese/)
  })

  it('modo opaco com cor transparente não pinta', () => {
    expect(resolveBackground(element({ 'background.mode': '"2"', 'background.color': '"553648127"' })).css).toBeNull()
  })

  it('modo por expressão usa o padrão declarado', () => {
    expect(resolveBackground(element({ 'background.mode': '"1~tif(a, 2, 1)"', 'background.color': '"255"' }))).toMatchObject({ mode: 'dynamic', css: null })
    expect(resolveBackground(element({ 'background.mode': '"2~tif(a, 1, 2)"', 'background.color': '"255"' }))).toMatchObject({ mode: 'dynamic', css: '#ff0000' })
  })

  it('modo desconhecido é opaco, com motivo; ausente pinta só cor traduzível', () => {
    expect(resolveBackground(element({ 'background.mode': '"7"', 'background.color': '"255"' })).reason).toMatch(/não documentado/)
    expect(resolveBackground(element({})).css).toBeNull()
  })
})
