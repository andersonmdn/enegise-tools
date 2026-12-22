import type { LabElement } from '../model/types'
import { integerAttr } from '../model/values'

/**
 * Aparência aproximada das formas geométricas (experimental, etapa 7): cor, estilo do traço e
 * preenchimento a partir dos atributos do SRD. Só leitura para o desenho; nada é gravado.
 *
 * **Cores (V-04 pendente):** um inteiro de 0 a 16777215 é lido como cor RGB do PowerBuilder
 * (vermelho + verde × 256 + azul × 65536, como a função RGB). Valores acima disso (cores do
 * sistema, transparente) não são traduzidos: o desenho usa a cor neutra de cada parte e informa
 * isso. A tela e o monitor do PowerBuilder podem mostrar tons diferentes.
 *
 * **Códigos (DataWindow Reference):** `pen.style` 0 contínuo, 1 tracejado, 2 pontilhado,
 * 3 traço e ponto, 4 traço e dois pontos, 5 sem traço; `brush.hatch` 0 a 5 hachuras, 6 sólido,
 * 7 transparente. Código desconhecido cai no padrão (traço contínuo, sem preenchimento).
 */

export type Dash = 'solid' | 'dash' | 'dot' | 'dashdot' | 'dashdotdot' | 'none'
export type Fill = { readonly kind: 'none' } | { readonly kind: 'solid'; readonly color: string } | { readonly kind: 'hatch'; readonly pattern: number; readonly color: string }

export interface ShapeLook {
  /** Cor CSS do traço; `null` = cor neutra do desenho (valor ausente, do sistema ou fora da faixa). */
  readonly stroke: string | null
  readonly dash: Dash
  readonly fill: Fill
}

const DASHES: readonly Dash[] = ['solid', 'dash', 'dot', 'dashdot', 'dashdotdot', 'none']
/** Cor neutra do preenchimento quando o valor não é traduzível. */
const NEUTRAL_FILL = '#f3f4f6'

/** Inteiro RGB do PowerBuilder → `#rrggbb`; `null` fora de 0..16777215. */
export function pbColor(value: number | null): string | null {
  if (value === null || !Number.isInteger(value) || value < 0 || value > 0xffffff) return null
  const red = value & 0xff
  const green = (value >> 8) & 0xff
  const blue = (value >> 16) & 0xff
  return `#${[red, green, blue].map((part) => part.toString(16).padStart(2, '0')).join('')}`
}

function integer(element: LabElement, name: string): number | null {
  const read = integerAttr(element.attrs, name)
  return read.status === 'ok' ? read.value : null
}

export function shapeLook(element: LabElement): ShapeLook {
  const style = integer(element, 'pen.style')
  const dash = style !== null && style >= 0 && style < DASHES.length ? DASHES[style] : 'solid'
  const stroke = pbColor(integer(element, 'pen.color'))
  if (element.control === 'line') return { stroke, dash, fill: { kind: 'none' } }
  const hatch = integer(element, 'brush.hatch')
  const color = pbColor(integer(element, 'brush.color')) ?? NEUTRAL_FILL
  let fill: Fill = { kind: 'none' }
  if (hatch === 6) fill = { kind: 'solid', color }
  else if (hatch !== null && hatch >= 0 && hatch <= 5) fill = { kind: 'hatch', pattern: hatch, color }
  return { stroke, dash, fill }
}

/** Traço CSS para bordas (`border-style`). */
export function cssBorderStyle(dash: Dash): 'solid' | 'dashed' | 'dotted' | 'none' {
  if (dash === 'none') return 'none'
  if (dash === 'dot') return 'dotted'
  return dash === 'solid' ? 'solid' : 'dashed'
}

/** `stroke-dasharray` do SVG, proporcional à espessura. */
export function svgDashArray(dash: Dash, width: number): string | undefined {
  const w = Math.max(1, width)
  switch (dash) {
    case 'dash':
      return `${6 * w} ${3 * w}`
    case 'dot':
      return `${w} ${2 * w}`
    case 'dashdot':
      return `${6 * w} ${2 * w} ${w} ${2 * w}`
    case 'dashdotdot':
      return `${6 * w} ${2 * w} ${w} ${2 * w} ${w} ${2 * w}`
    default:
      return undefined
  }
}

/** Fundo CSS do preenchimento: sólido ou hachura por gradiente repetido. */
export function cssFill(fill: Fill): string | undefined {
  if (fill.kind === 'none') return undefined
  if (fill.kind === 'solid') return fill.color
  const line = `${fill.color} 0 1px, transparent 1px 6px`
  switch (fill.pattern) {
    case 0:
      return `repeating-linear-gradient(0deg, ${line})`
    case 1:
      return `repeating-linear-gradient(-45deg, ${line})`
    case 2:
      return `repeating-linear-gradient(90deg, ${line})`
    case 3:
      return `repeating-linear-gradient(0deg, ${line}), repeating-linear-gradient(90deg, ${line})`
    case 4:
      return `repeating-linear-gradient(45deg, ${line})`
    default:
      return `repeating-linear-gradient(45deg, ${line}), repeating-linear-gradient(-45deg, ${line})`
  }
}
