import type { LabElement } from '../model/types'
import { findAttr, integerAttr, splitExpression } from '../model/values'
import { REFERENCE_COLORS } from './colors'
import { toDisplayFontSize, type DisplayFont, type UnitScale } from './units'

/**
 * Tipografia e caixa dos controles com texto, só para a visualização. O tamanho vem da conversão
 * única de `font.height` (`rendering/units.ts`); aqui ficam família, peso, estilos, alinhamento,
 * rotação e borda. Nada do SRD é alterado, e nenhuma fonte é baixada: a família original vem
 * primeiro e, se o computador não a tiver, o navegador usa os substitutos locais da lista.
 *
 * Fatos documentados (Appeon PowerBuilder 2022 R3):
 * - DataWindow Reference, "Alignment": 0 esquerda (padrão), 1 direita, 2 centro, 3 justificado; em
 *   texto justificado a última linha não é esticada.
 * - Users Guide, "Font.Weight": 400 normal e 700 negrito são os mais usados.
 * - Users Guide, "Font.Escapement": décimos de grau; 0 é horizontal; o alinhamento muda o ponto de
 *   rotação (esquerda: canto inferior esquerdo; direita: canto superior direito; centro: centro).
 *   No Painter (Design) a rotação não aparece; só em execução.
 * - Users Guide, "Border": 0 nenhuma, 1 sombra, 2 caixa, 3 redimensionável, 4 sublinhado,
 *   5 3D rebaixado, 6 3D elevado.
 *
 * Não documentado aqui: a métrica exata do texto do Windows (GDI) contra a do navegador. O
 * tamanho é fiel à unidade; o desenho de cada letra depende da fonte disponível.
 */

/**
 * Substitutos locais por família, do mais parecido ao genérico. Só nomes de fontes comuns no
 * Windows, macOS e Linux; nenhuma é carregada da rede.
 */
const SUBSTITUTES: Record<string, readonly string[]> = {
  'ms sans serif': ['Microsoft Sans Serif', 'Tahoma', 'Arial', 'Liberation Sans', 'sans-serif'],
  'microsoft sans serif': ['Tahoma', 'Arial', 'Liberation Sans', 'sans-serif'],
  'ms serif': ['Times New Roman', 'Liberation Serif', 'serif'],
  arial: ['Liberation Sans', 'Helvetica', 'sans-serif'],
  tahoma: ['Verdana', 'Segoe UI', 'Arial', 'sans-serif'],
  verdana: ['Tahoma', 'Arial', 'sans-serif'],
  'segoe ui': ['Tahoma', 'Arial', 'sans-serif'],
  'courier new': ['Courier', 'Liberation Mono', 'monospace'],
  courier: ['Courier New', 'Liberation Mono', 'monospace'],
  'times new roman': ['Times', 'Liberation Serif', 'serif'],
  'lucida console': ['Consolas', 'Courier New', 'monospace'],
  consolas: ['Lucida Console', 'Courier New', 'monospace'],
}

/** `font.family` do Windows (LOGFONT): 1 roman, 2 swiss, 3 modern, 4 script, 5 decorative. */
const FAMILY_GENERIC: Record<number, string> = { 1: 'serif', 2: 'sans-serif', 3: 'monospace', 4: 'cursive', 5: 'fantasy' }

export interface FontFace {
  /** Nome original do SRD, sem alteração; `null` sem `font.face` literal. */
  readonly original: string | null
  /** Pilha CSS: original primeiro, depois os substitutos locais. */
  readonly stack: string
  /** Primeiro substituto, para avisar quando a original não existir no computador. */
  readonly substitute: string
}

/** Limpa só o que poderia sair da declaração CSS; o nome exibido continua o original. */
function cssName(name: string): string {
  return `"${name.replace(/["\\;{}<>\r\n]/g, '')}"`
}

export function fontFace(element: LabElement): FontFace {
  const face = findAttr(element.attrs, 'font.face')
  const family = integerAttr(element.attrs, 'font.family')
  const pitch = integerAttr(element.attrs, 'font.pitch')
  const generic =
    family.status === 'ok' && FAMILY_GENERIC[family.value]
      ? FAMILY_GENERIC[family.value]
      : pitch.status === 'ok' && pitch.value === 1
        ? 'monospace'
        : 'sans-serif'
  const original = face && (face.reading === 'text' || face.reading === 'literal') ? face.value.trim() : null
  if (!original) return { original: null, stack: `Arial, ${generic}`, substitute: 'Arial' }
  // `Object.hasOwn`: um nome como "constructor" não pode buscar algo do protótipo do objeto.
  const key = original.toLowerCase()
  const list = Object.hasOwn(SUBSTITUTES, key) ? SUBSTITUTES[key] : ['Arial', generic]
  const names = [original, ...list.filter((name) => name !== generic), generic]
  const unique = [...new Set(names)]
  return {
    original,
    stack: unique.map((name) => (['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy'].includes(name) ? name : cssName(name))).join(', '),
    substitute: list[0],
  }
}

const PROBE_TEXT = 'mmmmmmmmmmlliWWwi0Oo@#ÁÇ'
const availability = new Map<string, boolean | null>()

/**
 * A fonte está instalada neste computador? Mede um texto com a fonte e com cada família genérica
 * num canvas fora da tela: se a largura nunca muda, o navegador usou a reserva. Tudo local, sem
 * download. (`document.fonts.check` não serve: devolve `true` também para fontes inexistentes.)
 * `null` = não foi possível saber (ambiente sem `OffscreenCanvas`).
 */
export function isFontAvailable(name: string): boolean | null {
  const cached = availability.get(name)
  if (cached !== undefined) return cached
  let result: boolean | null = null
  try {
    const context = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(8, 8).getContext('2d') : null
    if (context) {
      result = false
      for (const generic of ['monospace', 'serif', 'sans-serif']) {
        context.font = `72px ${generic}`
        const base = context.measureText(PROBE_TEXT).width
        context.font = `72px ${cssName(name)}, ${generic}`
        if (context.measureText(PROBE_TEXT).width !== base) {
          result = true
          break
        }
      }
    }
  } catch {
    result = null
  }
  availability.set(name, result)
  return result
}

export type HorizontalAlign = 'left' | 'right' | 'center' | 'justify'

/** Valor literal ou padrão declarado de uma expressão; a expressão não é avaliada. */
export function staticInteger(element: LabElement, name: string): { value: number | null; dynamic: boolean } {
  const attr = findAttr(element.attrs, name)
  if (!attr) return { value: null, dynamic: false }
  if (attr.reading === 'integer') return { value: Number.parseInt(attr.value, 10), dynamic: false }
  if (attr.reading === 'expression') {
    const parts = splitExpression(attr)
    const text = parts?.defaultValue.trim() ?? ''
    return { value: /^-?\d+$/.test(text) ? Number.parseInt(text, 10) : null, dynamic: true }
  }
  return { value: null, dynamic: false }
}

export function horizontalAlign(element: LabElement): HorizontalAlign {
  const { value } = staticInteger(element, 'alignment')
  if (value === 1) return 'right'
  if (value === 2) return 'center'
  if (value === 3) return 'justify'
  return 'left'
}

export interface TextLook {
  readonly font: DisplayFont
  readonly face: FontFace
  readonly weight: number | null
  readonly italic: boolean
  readonly underline: boolean
  readonly strikethrough: boolean
  readonly align: HorizontalAlign
  /** Rotação em graus (sentido anti-horário, como no Windows); 0 sem rotação. */
  readonly rotation: number
  /** Algum atributo de fonte ou alinhamento é dinâmico (expressão não avaliada). */
  readonly dynamic: boolean
}

function flag(element: LabElement, name: string): { on: boolean; dynamic: boolean } {
  const { value, dynamic } = staticInteger(element, name)
  return { on: value !== null && value !== 0, dynamic }
}

export function textLook(element: LabElement, scale: UnitScale): TextLook {
  const weight = staticInteger(element, 'font.weight')
  const italic = flag(element, 'font.italic')
  const underline = flag(element, 'font.underline')
  const strike = flag(element, 'font.strikethrough')
  const escapement = staticInteger(element, 'font.escapement')
  const align = staticInteger(element, 'alignment')
  return {
    font: toDisplayFontSize(scale, integerAttr(element.attrs, 'font.height')),
    face: fontFace(element),
    weight: weight.value !== null && weight.value >= 1 && weight.value <= 1000 ? weight.value : null,
    italic: italic.on,
    underline: underline.on,
    strikethrough: strike.on,
    align: horizontalAlign(element),
    rotation: escapement.value ? escapement.value / 10 : 0,
    dynamic: weight.dynamic || italic.dynamic || underline.dynamic || strike.dynamic || escapement.dynamic || align.dynamic,
  }
}

export type BorderKind = 'none' | 'shadowbox' | 'box' | 'resize' | 'underline' | 'lowered' | 'raised'
const BORDERS: readonly BorderKind[] = ['none', 'shadowbox', 'box', 'resize', 'underline', 'lowered', 'raised']

/** Borda do controle (`border`); ausente ou desconhecida: sem borda. */
export function borderKind(element: LabElement): BorderKind {
  const { value } = staticInteger(element, 'border')
  return value !== null && value >= 0 && value < BORDERS.length ? BORDERS[value] : 'none'
}

/**
 * Relevo 3D clássico do Windows, em duas camadas de 1 pixel (externa e interna), como medido no
 * Painter: rebaixado = sombra e sombra escura em cima/à esquerda, luz interna e luz embaixo/à
 * direita; elevado = o inverso. `scale` multiplica a espessura (zoom).
 */
export function reliefShadow(kind: 'lowered' | 'raised', scale = 1): string {
  const c = REFERENCE_COLORS
  const [outerTL, innerTL, innerBR, outerBR] = kind === 'lowered' ? [c.shadow, c.darkShadow, c.light, c.highlight] : [c.highlight, c.light, c.shadow, c.darkShadow]
  // Pixel inteiro, nunca menos de 1: em zoom fracionário o traço não borra.
  const one = reliefUnit(scale)
  const two = one * 2
  return [`inset ${one}px ${one}px 0 0 ${outerTL}`, `inset -${one}px -${one}px 0 0 ${outerBR}`, `inset ${two}px ${two}px 0 0 ${innerTL}`, `inset -${two}px -${two}px 0 0 ${innerBR}`].join(', ')
}

/** Espessura de uma camada do relevo na tela: 1 px a 100%, inteira e nunca menor que 1. */
export function reliefUnit(zoom: number): number {
  return Math.max(1, Math.round(zoom))
}

/**
 * Borda em CSS, desenhada dentro da caixa (`box-shadow` inset). Usada assim pelo Button (relevo
 * da própria face). Nos demais controles, as bordas 3D ficam fora da caixa (`outsideFrame`).
 */
export function borderCss(kind: BorderKind, color: string): { boxShadow?: string; borderBottom?: string } {
  switch (kind) {
    case 'box':
    case 'resize':
      return { boxShadow: `inset 0 0 0 1px ${color}` }
    case 'shadowbox':
      return { boxShadow: `inset 0 0 0 1px ${color}, 2px 2px 0 0 ${color}` }
    case 'underline':
      return { borderBottom: `1px solid ${color}` }
    case 'lowered':
    case 'raised':
      return { boxShadow: reliefShadow(kind) }
    default:
      return {}
  }
}

/**
 * Bordas 3D (5 rebaixada, 6 elevada) de Text, Column e Compute: o Painter as desenha **fora** da
 * caixa do controle, com 2 pixels, sem mudar a área do conteúdo. Medido na calibração visual
 * (borda 5 de Column); a 6 segue o mesmo desenho por analogia, a confirmar no PowerBuilder.
 * `null` para as demais bordas, que continuam dentro da caixa.
 */
export function outsideFrame(kind: BorderKind): { kind: 'lowered' | 'raised'; width: number } | null {
  return kind === 'lowered' || kind === 'raised' ? { kind, width: 2 } : null
}

export const ALIGN_LABEL: Record<HorizontalAlign, string> = { left: 'esquerda', right: 'direita', center: 'centro', justify: 'justificado' }
export const BORDER_LABEL: Record<BorderKind, string> = {
  none: 'nenhuma',
  shadowbox: 'caixa com sombra',
  box: 'caixa',
  resize: 'redimensionável',
  underline: 'sublinhado',
  lowered: '3D rebaixada',
  raised: '3D elevada',
}
