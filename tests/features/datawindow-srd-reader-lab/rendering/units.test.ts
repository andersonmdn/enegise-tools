import { describe, expect, it } from 'vitest'
import {
  FALLBACK_FONT_POINTS,
  fromDisplayHeight,
  fromDisplayWidth,
  fromDisplayX,
  fromDisplayY,
  pointsToPx,
  REFERENCE_PROFILE,
  resolveUnits,
  toDisplayFontSize,
  gdiFontPx,
  toDisplayHeight,
  toDisplayStroke,
  toDisplayWidth,
  toDisplayX,
  toDisplayY,
  unitScale,
} from '@/features/datawindow-srd-reader-lab/rendering/units'

const pbu = unitScale('0')
const pixels = unitScale('1')
const inch = unitScale('2')
const cm = unitScale('3')

describe('resolveUnits', () => {
  it('reconhece os quatro valores documentados', () => {
    expect(['0', '1', '2', '3'].map((raw) => resolveUnits(raw))).toEqual([
      { status: 'declared', code: 0, kind: 'pbu' },
      { status: 'declared', code: 1, kind: 'display-pixels' },
      { status: 'declared', code: 2, kind: 'thousandths-inch' },
      { status: 'declared', code: 3, kind: 'thousandths-cm' },
    ])
  })

  it('não presume unidade ausente nem desconhecida', () => {
    expect(resolveUnits(null)).toEqual({ status: 'missing' })
    expect(resolveUnits('4')).toEqual({ status: 'unknown', raw: '4' })
    expect(resolveUnits('pbu')).toEqual({ status: 'unknown', raw: 'pbu' })
  })
})

describe('unitScale: fator por unidade, sem zoom', () => {
  it('units=0 usa a referência: 7/32 px por PBU na horizontal e 1/4 na vertical', () => {
    expect(pbu.basis).toBe('reference')
    expect(toDisplayX(pbu, 32)).toBeCloseTo(7)
    expect(toDisplayWidth(pbu, 3200)).toBeCloseTo(700)
    expect(toDisplayY(pbu, 64)).toBe(16)
    expect(toDisplayHeight(pbu, 76)).toBe(19)
    // A referência equivale a 438,857 PBU (X) e 384 PBU (Y) por polegada lógica.
    expect(REFERENCE_PROFILE.pbuPerInchX).toBeCloseTo(438.857, 3)
    expect(REFERENCE_PROFILE.pbuPerInchY).toBe(384)
  })

  it('units=1 é 1:1 a 96 DPI', () => {
    expect(toDisplayX(pixels, 150)).toBe(150)
    expect(toDisplayY(pixels, 20)).toBe(20)
    expect(unitScale('1', { ...REFERENCE_PROFILE, logicalDpi: 120 }).pxPerUnitX).toBe(0.8)
  })

  it('units=2: 1000 = uma polegada lógica = 96 px CSS, nos dois eixos', () => {
    expect(inch.basis).toBe('documented')
    expect(toDisplayX(inch, 1000)).toBeCloseTo(96)
    expect(toDisplayY(inch, 250)).toBeCloseTo(24)
  })

  it('units=3: 1000 = um centímetro lógico = 96/2,54 px CSS; 2540 equivalem a 1000 de units=2', () => {
    expect(toDisplayX(cm, 1000)).toBeCloseTo(37.795, 3)
    expect(toDisplayY(cm, 2540)).toBeCloseTo(toDisplayY(inch, 1000))
  })

  it('a unidade documentada não depende do perfil de referência', () => {
    const other = { ...REFERENCE_PROFILE, logicalDpi: 144, pbuPerInchX: 500, pbuPerInchY: 500 }
    expect(unitScale('2', other).pxPerUnitX).toBe(inch.pxPerUnitX)
    expect(unitScale('3', other).pxPerUnitY).toBe(cm.pxPerUnitY)
  })

  it('unidade ausente ou desconhecida não é convertida e fica identificada', () => {
    for (const raw of [null, '7']) {
      const scale = unitScale(raw)
      expect(scale.basis).toBe('none')
      expect(toDisplayX(scale, 123)).toBe(123)
      expect(scale.unitLabel).toMatch(/não identificada/)
    }
  })
})

describe('conversão inversa', () => {
  it('fromDisplay(toDisplay(v)) devolve o valor nativo em todos os eixos e unidades', () => {
    for (const scale of [pbu, pixels, inch, cm, unitScale(null)]) {
      for (const value of [0, 1, 7, 32, 76, 333, 1413, 3799, -15]) {
        expect(fromDisplayX(scale, toDisplayX(scale, value))).toBe(value)
        expect(fromDisplayY(scale, toDisplayY(scale, value))).toBe(value)
        expect(fromDisplayWidth(scale, toDisplayWidth(scale, value))).toBe(value)
        expect(fromDisplayHeight(scale, toDisplayHeight(scale, value))).toBe(value)
      }
    }
  })

  it('arredonda ao inteiro nativo mais próximo, sem -0', () => {
    expect(fromDisplayX(pbu, 1)).toBe(5) // 4,571 PBU
    expect(fromDisplayY(pbu, 1)).toBe(4)
    expect(fromDisplayY(pbu, 0.3)).toBe(1) // 1,2 PBU
    expect(Object.is(fromDisplayX(pbu, -0.1), 0)).toBe(true)
    expect(fromDisplayX(inch, 10)).toBe(104) // 104,17 milésimos de polegada
  })

  it('zoom fica fora da conversão: remover o zoom antes dá o mesmo valor em qualquer escala', () => {
    const screenDelta = (zoom: number) => toDisplayY(pbu, 120) * zoom
    for (const zoom of [0.25, 0.5, 1, 1.5, 2]) expect(fromDisplayY(pbu, screenDelta(zoom) / zoom)).toBe(120)
  })
})

describe('toDisplayFontSize', () => {
  it('negativo: pontos tipográficos, pt × 96 / 72, em qualquer unidade', () => {
    for (const scale of [pbu, pixels, inch, cm, unitScale(null)]) {
      expect(toDisplayFontSize(scale, { status: 'ok', value: -10 })).toMatchObject({ px: 13, source: 'points', reason: null })
    }
    expect(pointsToPx(9)).toBe(12)
    expect(pointsToPx(10)).toBeCloseTo(13.333, 3)
  })

  it('altura desenhada em pixel inteiro, como o GDI (10 pt → 13 px; 8 pt → 11 px)', () => {
    expect(toDisplayFontSize(pbu, { status: 'ok', value: -10 }).px).toBe(13)
    expect(toDisplayFontSize(pbu, { status: 'ok', value: -8 }).px).toBe(11)
    expect(toDisplayFontSize(pbu, { status: 'ok', value: -9 }).px).toBe(12)
    expect(toDisplayFontSize(pbu, { status: 'ok', value: 50 }).px).toBe(13) // 12,5 px em PBU
    expect(gdiFontPx(0.2)).toBe(1)
    expect(gdiFontPx(12.5)).toBe(13)
    expect(gdiFontPx(12.49)).toBe(12)
    // O valor exato fica guardado para mostrar o tamanho do SRD sem arredondamento.
    expect(toDisplayFontSize(pbu, { status: 'ok', value: -10 }).exactPx).toBeCloseTo(13.333, 3)
  })

  it('positivo: unidade do DataWindow, no eixo vertical', () => {
    expect(toDisplayFontSize(pbu, { status: 'ok', value: 64 })).toMatchObject({ px: 16, exactPx: 16, source: 'units', reason: null })
    // Exemplo da documentação: 500 milésimos de polegada = meia polegada = 48 px CSS.
    expect(toDisplayFontSize(inch, { status: 'ok', value: 500 }).px).toBeCloseTo(48)
    expect(toDisplayFontSize(pixels, { status: 'ok', value: 13 }).px).toBe(13)
  })

  it('expressão, ausência, zero e unidade desconhecida usam o tamanho de reserva identificado', () => {
    const cases = [
      [pbu, { status: 'not-integer', reading: 'expression' }, /expressão/],
      [pbu, { status: 'not-integer', reading: 'text' }, /inteiro literal/],
      [pbu, { status: 'missing' }, /ausente/],
      [pbu, { status: 'ok', value: 0 }, /igual a 0/],
      [unitScale('9'), { status: 'ok', value: 64 }, /não identificada/],
    ] as const
    for (const [scale, read, reason] of cases) {
      const font = toDisplayFontSize(scale, read)
      expect(font.source).toBe('fallback')
      expect(font.px).toBe(Math.round(pointsToPx(FALLBACK_FONT_POINTS)))
      expect(font.reason).toMatch(reason)
    }
  })
})

describe('toDisplayStroke', () => {
  it('usa o menor fator dos dois eixos', () => {
    expect(toDisplayStroke(pbu, 32)).toBeCloseTo(7)
    expect(toDisplayStroke(pixels, 2)).toBe(2)
  })
})
