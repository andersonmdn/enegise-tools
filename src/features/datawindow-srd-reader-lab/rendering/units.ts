import type { IntegerRead } from '../model/values'

/**
 * Conversão das unidades do DataWindow para pixels CSS, só para a visualização.
 *
 * O documento de trabalho guarda sempre os valores nativos do SRD; esta camada transforma na
 * ida (desenho) e na volta (arraste e redimensionamento). Ela não conhece React nem o zoom: o
 * zoom é aplicado depois, por quem desenha, como uma escala separada.
 *
 * Fatos documentados (Appeon PowerBuilder 2022, DataWindow Reference, "Units"; Users Guide,
 * "About PowerBuilder units" e "Font.Height"):
 * - `units`: 0 PowerBuilder units, 1 pixels de tela, 2 milésimos de polegada lógica,
 *   3 milésimos de centímetro lógico;
 * - o PBU é definido em polegadas lógicas; o Windows usa tipicamente 96 pixels por polegada lógica;
 * - `UnitsToPixels`/`PixelsToUnits` convertem em separado na horizontal e na vertical;
 * - `font.height` positivo está na unidade do DataWindow; negativo é tamanho em pontos.
 *
 * Não documentado: quantos PBU cabem em uma polegada lógica. O perfil de referência usa a
 * relação conhecida pela comunidade a 96 DPI (1 pixel = 32/7 PBU na horizontal e 4 PBU na
 * vertical). Essa relação não está comprovada para o PowerBuilder 2022 R3: depende de calibração
 * (ver `docs/superpowers/plans/2026-12-21-srd-reader-lab-unidades.md`).
 */

/** Pixels CSS por polegada (CSS Values and Units: 1in = 96px). */
export const CSS_PX_PER_INCH = 96
/** Pontos tipográficos por polegada (CSS e Windows: 1pt = 1/72 in). */
export const POINTS_PER_INCH = 72
export const CM_PER_INCH = 2.54

/** Tamanho usado só para desenhar texto cujo `font.height` não pôde ser convertido. Não vem do SRD. */
export const FALLBACK_FONT_POINTS = 10

export type DwUnitsKind = 'pbu' | 'display-pixels' | 'thousandths-inch' | 'thousandths-cm'

export type UnitsResolution =
  | { readonly status: 'declared'; readonly code: 0 | 1 | 2 | 3; readonly kind: DwUnitsKind }
  /** `datawindow(...)` sem `units`, ou sem `datawindow(...)`. */
  | { readonly status: 'missing' }
  /** Valor fora da tabela documentada, ou não numérico. */
  | { readonly status: 'unknown'; readonly raw: string }

/**
 * Configuração de referência do ambiente de exibição. Não é medida do ambiente do usuário: é a
 * suposição explícita sob a qual o desenho é calculado.
 */
export interface DisplayProfile {
  readonly id: string
  readonly label: string
  /** Pixels de tela por polegada lógica. Afeta só `units=1`. */
  readonly logicalDpi: number
  /** PBU por polegada lógica, na horizontal e na vertical. Não documentado: hipótese calibrável. */
  readonly pbuPerInchX: number
  readonly pbuPerInchY: number
}

/** Windows a 96 DPI (escala 100%): 1 px = 32/7 PBU (X) e 4 PBU (Y). Hipótese a calibrar (V-03). */
export const REFERENCE_PROFILE: DisplayProfile = {
  id: 'windows-96dpi-community',
  label: 'Referência Windows 96 DPI (relação PBU da comunidade, não comprovada)',
  logicalDpi: 96,
  pbuPerInchX: (96 * 32) / 7,
  pbuPerInchY: 96 * 4,
}

/**
 * Como os valores são levados à tela:
 * - `documented`: fórmula derivada só da documentação e da definição de pixel CSS;
 * - `reference`: depende do perfil de referência (hipótese a calibrar);
 * - `none`: sem conversão; valores desenhados como pixels CSS e identificados como tal.
 */
export type ConversionBasis = 'documented' | 'reference' | 'none'

export interface UnitScale {
  readonly resolution: UnitsResolution
  readonly profile: DisplayProfile
  /** Pixels CSS (zoom 100%) por unidade nativa. */
  readonly pxPerUnitX: number
  readonly pxPerUnitY: number
  readonly basis: ConversionBasis
  /** Nome da unidade nativa, para o painel. */
  readonly unitLabel: string
  /** Abreviação para réguas e campos. */
  readonly unitShort: string
}

const UNIT_KINDS: Record<0 | 1 | 2 | 3, DwUnitsKind> = {
  0: 'pbu',
  1: 'display-pixels',
  2: 'thousandths-inch',
  3: 'thousandths-cm',
}

/** Lê o valor bruto de `datawindow(units=...)`, sem presumir o que falta. */
export function resolveUnits(raw: string | null): UnitsResolution {
  if (raw === null) return { status: 'missing' }
  const text = raw.trim()
  if (/^[0-3]$/.test(text)) {
    const code = Number(text) as 0 | 1 | 2 | 3
    return { status: 'declared', code, kind: UNIT_KINDS[code] }
  }
  return { status: 'unknown', raw }
}

export function unitScale(raw: string | null, profile: DisplayProfile = REFERENCE_PROFILE): UnitScale {
  const resolution = resolveUnits(raw)
  const base = { resolution, profile }
  if (resolution.status !== 'declared') {
    const what = resolution.status === 'missing' ? 'units ausente' : `units=${resolution.raw} desconhecido`
    return { ...base, pxPerUnitX: 1, pxPerUnitY: 1, basis: 'none', unitLabel: `unidade não identificada (${what})`, unitShort: '?' }
  }
  switch (resolution.kind) {
    case 'pbu':
      return {
        ...base,
        pxPerUnitX: CSS_PX_PER_INCH / profile.pbuPerInchX,
        pxPerUnitY: CSS_PX_PER_INCH / profile.pbuPerInchY,
        basis: 'reference',
        unitLabel: 'PowerBuilder units (units=0)',
        unitShort: 'PBU',
      }
    case 'display-pixels': {
      const px = CSS_PX_PER_INCH / profile.logicalDpi
      return { ...base, pxPerUnitX: px, pxPerUnitY: px, basis: 'reference', unitLabel: 'pixels de tela (units=1)', unitShort: 'px' }
    }
    case 'thousandths-inch': {
      const px = CSS_PX_PER_INCH / 1000
      return { ...base, pxPerUnitX: px, pxPerUnitY: px, basis: 'documented', unitLabel: '1/1000 de polegada lógica (units=2)', unitShort: '‰in' }
    }
    case 'thousandths-cm': {
      const px = CSS_PX_PER_INCH / CM_PER_INCH / 1000
      return { ...base, pxPerUnitX: px, pxPerUnitY: px, basis: 'documented', unitLabel: '1/1000 de centímetro lógico (units=3)', unitShort: '‰cm' }
    }
  }
}

// Ida: unidade nativa → pixels CSS a 100%. Posição e tamanho usam o mesmo fator do eixo.

export function toDisplayX(scale: UnitScale, value: number): number {
  return value * scale.pxPerUnitX
}

export function toDisplayY(scale: UnitScale, value: number): number {
  return value * scale.pxPerUnitY
}

export const toDisplayWidth = toDisplayX
export const toDisplayHeight = toDisplayY

/**
 * Volta: pixels CSS a 100% → unidade nativa, arredondada ao inteiro mais próximo (o SRD só
 * guarda inteiros). Usar sobre o deslocamento total do gesto, nunca acumulando passos, para o
 * arredondamento não se somar.
 */
export function fromDisplayX(scale: UnitScale, px: number): number {
  return roundNative(px / scale.pxPerUnitX)
}

export function fromDisplayY(scale: UnitScale, px: number): number {
  return roundNative(px / scale.pxPerUnitY)
}

export const fromDisplayWidth = fromDisplayX
export const fromDisplayHeight = fromDisplayY

function roundNative(value: number): number {
  const rounded = Math.round(value)
  // Evita -0, que viraria "-0" ao ser gravado.
  return rounded === 0 ? 0 : rounded
}

/**
 * Espessura de traço (`pen.width`), na unidade do DataWindow. A documentação não diz em que
 * eixo ela é medida; usa-se o menor fator dos dois eixos (hipótese, sem efeito fora de PBU).
 */
export function toDisplayStroke(scale: UnitScale, value: number): number {
  return value * Math.min(scale.pxPerUnitX, scale.pxPerUnitY)
}

export type FontSizeSource =
  /** `font.height` negativo: pontos tipográficos. */
  | 'points'
  /** `font.height` positivo: unidade do DataWindow, eixo vertical. */
  | 'units'
  /** Sem valor convertível: tamanho de desenho, não do SRD. */
  | 'fallback'

export interface DisplayFont {
  /** Pixels CSS a 100%, antes do zoom, inteiros como no GDI (é o tamanho desenhado). */
  readonly px: number
  /** Conversão exata, antes do arredondamento do GDI (para mostrar o valor do SRD). */
  readonly exactPx: number
  readonly source: FontSizeSource
  /** Por que o tamanho é o de reserva. */
  readonly reason: string | null
}

/**
 * Tamanho da fonte em pixels CSS a 100%. Um ponto é 1/72 de polegada lógica, e a polegada
 * lógica corresponde a 96 pixels CSS: `pt × 96 / 72`. Expressões não são avaliadas.
 *
 * O Windows (GDI) cria a fonte com altura inteira em pixels (`LOGFONT.lfHeight`, arredondada:
 * 10 pt a 96 dpi vira 13 px, não 13,33). Por isso o tamanho desenhado é arredondado. Medição na
 * calibração visual contra o Painter: com 13,33 px os textos saíam ~3% mais largos e quebravam
 * linha onde o Painter não quebra. Perfil de referência a 96 dpi (V-03 pendente).
 */
export function toDisplayFontSize(scale: UnitScale, read: IntegerRead): DisplayFont {
  const sized = (exactPx: number, source: FontSizeSource, reason: string | null = null): DisplayFont => ({ px: gdiFontPx(exactPx), exactPx, source, reason })
  const fallback = (reason: string): DisplayFont => sized(pointsToPx(FALLBACK_FONT_POINTS), 'fallback', reason)
  if (read.status === 'missing') return fallback('font.height ausente')
  if (read.status === 'not-integer') {
    return fallback(read.reading === 'expression' ? 'font.height definido por expressão, não avaliada' : 'font.height não é inteiro literal')
  }
  if (read.value < 0) return sized(pointsToPx(-read.value), 'points')
  if (read.value === 0) return fallback('font.height igual a 0')
  if (scale.basis === 'none') return fallback('font.height positivo com unidade do DataWindow não identificada')
  return sized(toDisplayY(scale, read.value), 'units')
}

/** Altura inteira de fonte, como o GDI; nunca menos de 1 pixel. */
export function gdiFontPx(px: number): number {
  return Math.max(1, Math.round(px))
}

export function pointsToPx(points: number): number {
  return (points * CSS_PX_PER_INCH) / POINTS_PER_INCH
}

/**
 * Passo do teclado em unidades nativas: `px` pixels CSS a 100% convertidos pelo eixo, nunca
 * menos de 1 unidade (em `units=0`, 1 px ≈ 5 PBU em X e 4 em Y pela referência).
 */
export function nativeStep(scale: UnitScale, axis: 'x' | 'y', px: number): number {
  const value = axis === 'x' ? fromDisplayX(scale, px) : fromDisplayY(scale, px)
  return Math.max(1, Math.abs(value))
}
