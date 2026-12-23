import { describe, expect, it } from 'vitest'
import type { LabElement } from '@/features/datawindow-srd-reader-lab/model/types'
import { readAttr } from '@/features/datawindow-srd-reader-lab/model/values'
import { borderCss, borderKind, fontFace, horizontalAlign, isFontAvailable, outsideFrame, reliefShadow, textLook } from '@/features/datawindow-srd-reader-lab/rendering/typography'
import { unitScale } from '@/features/datawindow-srd-reader-lab/rendering/units'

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

describe('família tipográfica', () => {
  it('mantém o nome original em primeiro e acrescenta substitutos locais', () => {
    const face = fontFace(element({ 'font.face': '"MS Sans Serif"' }))
    expect(face.original).toBe('MS Sans Serif')
    expect(face.stack).toBe('"MS Sans Serif", "Microsoft Sans Serif", "Tahoma", "Arial", "Liberation Sans", sans-serif')
    expect(face.substitute).toBe('Microsoft Sans Serif')
  })

  it('fonte desconhecida cai em Arial e na família genérica de font.family', () => {
    expect(fontFace(element({ 'font.face': '"Fonte Ficticia"', 'font.family': '"1"' })).stack).toBe('"Fonte Ficticia", "Arial", serif')
    expect(fontFace(element({ 'font.face': '"Fonte Ficticia"', 'font.pitch': '"1"' })).stack).toBe('"Fonte Ficticia", "Arial", monospace')
  })

  it('não deixa o nome sair da declaração CSS', () => {
    const face = fontFace(element({ 'font.face': '"Arial;} body{x"' }))
    expect(face.stack.startsWith('"Arial bodyx", ')).toBe(true)
    expect(face.original).toBe('Arial;} body{x')
  })

  it('sem font.face usa Arial', () => {
    expect(fontFace(element({}))).toEqual({ original: null, stack: 'Arial, sans-serif', substitute: 'Arial' })
  })

  it('a verificação de fonte instalada é local e tolera a falta da API', () => {
    expect([true, false, null]).toContain(isFontAvailable('Arial'))
  })
})

describe('alinhamento, estilo, rotação e borda (valores documentados)', () => {
  it.each([
    ['"0"', 'left'],
    ['"1"', 'right'],
    ['"2"', 'center'],
    ['"3"', 'justify'],
    ['"9"', 'left'],
  ])('alignment=%s → %s', (raw, align) => {
    expect(horizontalAlign(element({ alignment: raw }))).toBe(align)
  })

  it('lê peso, itálico, sublinhado, tachado e rotação em décimos de grau', () => {
    const look = textLook(element({ 'font.height': '"-10"', 'font.weight': '"700"', 'font.italic': '"1"', 'font.underline': '"1"', 'font.strikethrough': '"0"', 'font.escapement': '"450"' }), unitScale('0'))
    expect(look).toMatchObject({ weight: 700, italic: true, underline: true, strikethrough: false, rotation: 45, dynamic: false })
    expect(look.font.source).toBe('points')
  })

  it('atributo de fonte por expressão: padrão declarado, marcado como dinâmico', () => {
    const look = textLook(element({ 'font.weight': '"400~tif(a, 700, 400)"' }), unitScale('0'))
    expect(look).toMatchObject({ weight: 400, dynamic: true })
  })

  it.each([
    ['"0"', 'none'],
    ['"1"', 'shadowbox'],
    ['"2"', 'box'],
    ['"3"', 'resize'],
    ['"4"', 'underline'],
    ['"5"', 'lowered'],
    ['"6"', 'raised'],
  ])('border=%s → %s', (raw, kind) => {
    expect(borderKind(element({ border: raw }))).toBe(kind)
  })

  it('a borda é desenhada por dentro, sem mudar a geometria', () => {
    expect(borderCss('box', '#000000')).toEqual({ boxShadow: 'inset 0 0 0 1px #000000' })
    expect(borderCss('underline', '#000000')).toEqual({ borderBottom: '1px solid #000000' })
    expect(borderCss('none', '#000000')).toEqual({})
  })

  it('relevo 3D clássico em duas camadas, com as cores medidas no Painter', () => {
    expect(reliefShadow('lowered')).toBe('inset 1px 1px 0 0 #a0a0a0, inset -1px -1px 0 0 #ffffff, inset 2px 2px 0 0 #696969, inset -2px -2px 0 0 #e3e3e3')
    expect(reliefShadow('raised')).toBe('inset 1px 1px 0 0 #ffffff, inset -1px -1px 0 0 #696969, inset 2px 2px 0 0 #e3e3e3, inset -2px -2px 0 0 #a0a0a0')
    expect(reliefShadow('lowered', 2)).toContain('inset 4px 4px 0 0 #696969')
  })

  it('bordas 3D (5 e 6) ficam fora da caixa, com 2 px; as demais, dentro', () => {
    expect(outsideFrame('lowered')).toEqual({ kind: 'lowered', width: 2 })
    expect(outsideFrame('raised')).toEqual({ kind: 'raised', width: 2 })
    for (const kind of ['none', 'box', 'shadowbox', 'resize', 'underline'] as const) expect(outsideFrame(kind)).toBeNull()
  })
})
