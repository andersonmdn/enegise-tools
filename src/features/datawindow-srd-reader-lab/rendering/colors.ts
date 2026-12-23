import type { LabAttr, LabElement } from '../model/types'
import { findAttr, splitExpression } from '../model/values'

/**
 * Resolução central das cores do SRD para CSS, só para a visualização. Os componentes não
 * convertem cores: pedem aqui. O valor original fica sempre ao lado do resultado.
 *
 * **Fatos documentados (Appeon PowerBuilder 2022 R3):**
 * - Users Guide, "Specifying colors": a cor é um número; `red + 256*green + 256*256*blue`, cada
 *   componente de 0 a 255 (o mesmo da função RGB, PowerScript Reference). Logo, o byte baixo é o
 *   vermelho: a ordem **não** é a do `#rrggbb` do CSS.
 * - Users Guide, "Background.Color": "If Background.Mode is transparent, Background.Color is
 *   ignored"; a cor de fundo de uma linha é a que aparece entre os segmentos de traço não contínuo.
 * - DataWindow Reference, "Color": no DataWindow é o fundo; em Column, Compute e Text é a cor do
 *   texto; só a Column aceita expressão.
 * - Users Guide, "Choosing colors": as cores do sistema são as definidas pelo usuário no Windows
 *   e mudam com elas em tempo de execução. A documentação **não** publica os números.
 *
 * **Evidência da comunidade (não oficial):** o byte alto é um marcador: 0x02 texto da janela,
 * 0x04 face de botão, 0x08 barra de rolagem, 0x10 área de trabalho do aplicativo, 0x20
 * transparente, 0x40 fundo da janela (ex.: 1073741824, 67108864, 553648127). Essa leitura está no
 * perfil de referência abaixo, a confirmar na V-04. Exceção observada na calibração visual: com
 * 0x08 e bytes baixos diferentes de zero, o Painter não usa a cor da barra de rolagem (ver
 * `OBSERVED_SPECIAL_COLORS`); esses valores ficam sem tradução, salvo os observados.
 *
 * **Hipótese:** `background.mode=2`, frequente nas exportações, segue a constante OPAQUE (2) do
 * Windows GDI (SetBkMode: TRANSPARENT=1, OPAQUE=2). Fica marcada como hipótese.
 *
 * Expressões nunca são avaliadas: o valor antes do `~t` é o padrão declarado e é desenhado
 * marcado como dinâmico.
 */

export type ColorRepresentation =
  /** Inteiro de 0 a 16777215, pela fórmula documentada. */
  | 'rgb'
  /** Marcador de cor do sistema no byte alto (perfil de referência). */
  | 'system'
  /** Marcador de transparência no byte alto. */
  | 'transparent'
  /** Valor com `~t`: padrão declarado e expressão não avaliada. */
  | 'expression'
  /** Atributo ausente. */
  | 'missing'
  /** Não numérico, negativo ou marcador desconhecido. */
  | 'unknown'

export type ColorConfidence =
  /** Derivada só da documentação oficial. */
  | 'documented'
  /** Depende do perfil de referência (valores da comunidade e cores padrão do Windows). */
  | 'reference'
  /** Convenção plausível, sem documentação; ver o motivo. */
  | 'hypothesis'
  /** Não traduzida: a cor desenhada é a reserva do desenho, não do SRD. */
  | 'fallback'

export interface ResolvedColor {
  /** Valor como está no arquivo; `null` quando o atributo não existe. */
  readonly raw: string | null
  readonly representation: ColorRepresentation
  /** Inteiro lido (o padrão declarado, em expressões). */
  readonly numeric: number | null
  /** Cor CSS para desenhar; `null` = transparente (nada é pintado). */
  readonly css: string | null
  readonly confidence: ColorConfidence
  /** Nome da cor do sistema ou da transparência, para o painel. */
  readonly label: string | null
  /** Definida por expressão: o desenho usa o padrão declarado, nunca o resultado. */
  readonly dynamic: boolean
  /** Por que a cor desenhada não é a do SRD, ou o que é hipótese. */
  readonly reason: string | null
}

/** Uma cor do sistema do perfil de referência. */
export interface SystemColor {
  readonly flag: number
  readonly label: string
  /** Cor padrão do Windows 10/11 (tema claro) usada no desenho. */
  readonly css: string
}

/**
 * Perfil de referência das cores do sistema: marcador do byte alto (comunidade) e a cor padrão do
 * Windows 10/11 no tema claro. Não é medida do computador do usuário: o PowerBuilder usa as cores
 * do Windows de quem executa, e o tema pode mudá-las. A confirmar na V-04.
 */
export const SYSTEM_COLORS: readonly SystemColor[] = [
  { flag: 0x02, label: 'Texto da janela (Window Text)', css: '#000000' },
  { flag: 0x04, label: 'Face de botão (Button Face)', css: '#f0f0f0' },
  // Só com os bytes baixos zerados (134217728); com bytes baixos, ver OBSERVED_SPECIAL_COLORS.
  { flag: 0x08, label: 'Barra de rolagem (Scroll Bar)', css: '#c8c8c8' },
  { flag: 0x10, label: 'Área de trabalho do aplicativo (Application Workspace)', css: '#ababab' },
  { flag: 0x40, label: 'Fundo da janela (Window Background)', css: '#ffffff' },
]

/**
 * Cores de reserva do desenho, do mesmo perfil de referência: os componentes usam estas
 * constantes em vez de valores próprios.
 */
export const REFERENCE_COLORS = {
  /** Texto e traço sem cor traduzível (Window Text). */
  ink: '#000000',
  /** Folha sem cor traduzível (Window Background). */
  paper: '#ffffff',
  /** Botão sem fundo declarado (Button Face). */
  buttonFace: '#f0f0f0',
  /**
   * Relevo 3D clássico do Windows 10/11 (tema claro): luz, luz interna, sombra e sombra escura
   * (COLOR_BTNHIGHLIGHT, COLOR_3DLIGHT, COLOR_BTNSHADOW, COLOR_3DDKSHADOW). Valores medidos na
   * captura de referência do Painter: borda 3D rebaixada, seta de lista e caixa de seleção.
   */
  highlight: '#ffffff',
  light: '#e3e3e3',
  shadow: '#a0a0a0',
  darkShadow: '#696969',
} as const

/**
 * Números especiais com byte alto 0x08 e bytes baixos diferentes de zero: não são a barra de
 * rolagem. Só entram aqui os observados no Painter (hipótese de uma observação, a confirmar na V-04);
 * os demais ficam sem tradução.
 */
const OBSERVED_SPECIAL_COLORS: readonly { value: number; css: string; label: string }[] = [
  { value: 0x08000081, css: '#ff0000', label: 'Cor especial 0x08000081 (vermelho observado no Painter)' },
]

const TRANSPARENT_FLAG = 0x20
const SCROLL_BAR_FLAG = 0x08
const MAX_RGB = 0xffffff
const MAX_LONG = 0x7fffffff

/** Inteiro RGB do PowerBuilder → `#rrggbb`. Fórmula documentada: vermelho no byte baixo. */
export function rgbToCss(value: number): string {
  const red = value & 0xff
  const green = (value >> 8) & 0xff
  const blue = (value >> 16) & 0xff
  return `#${[red, green, blue].map((part) => part.toString(16).padStart(2, '0')).join('')}`
}

/** Componentes do inteiro RGB, para o painel. */
export function rgbParts(value: number): { red: number; green: number; blue: number } {
  return { red: value & 0xff, green: (value >> 8) & 0xff, blue: (value >> 16) & 0xff }
}

/** Resolve um número de cor, sem expressão. */
export function resolveColorNumber(value: number, raw: string | null = String(value)): ResolvedColor {
  const base = { raw, numeric: value, dynamic: false }
  if (!Number.isInteger(value) || value < 0 || value > MAX_LONG) {
    return { ...base, representation: 'unknown', css: null, confidence: 'fallback', label: null, reason: 'número fora da faixa de cores do PowerBuilder' }
  }
  if (value <= MAX_RGB) {
    return { ...base, representation: 'rgb', css: rgbToCss(value), confidence: 'documented', label: null, reason: null }
  }
  const flag = (value >>> 24) & 0xff
  const low = value & MAX_RGB
  if (flag === TRANSPARENT_FLAG) {
    return {
      ...base,
      representation: 'transparent',
      css: null,
      confidence: 'reference',
      label: 'Transparente',
      reason: 'marcador de transparência (valor da comunidade, a confirmar na V-04)',
    }
  }
  const observed = OBSERVED_SPECIAL_COLORS.find((item) => item.value === value)
  if (observed) {
    return {
      ...base,
      representation: 'system',
      css: observed.css,
      // Uma única observação no Painter, sem documentação: hipótese até a V-04.
      confidence: 'hypothesis',
      label: observed.label,
      reason: 'cor especial sem documentação: desenhada como observada na captura de referência do Painter (a confirmar na V-04)',
    }
  }
  if (flag === SCROLL_BAR_FLAG && low !== 0) {
    // Os bytes baixos mudam a cor: o Painter desenhou 0x08000081 em vermelho, não na cor da barra de rolagem.
    return { ...base, representation: 'unknown', css: null, confidence: 'fallback', label: null, reason: 'cor especial (byte alto 0x08 com bytes baixos) sem correspondência conhecida' }
  }
  const system = SYSTEM_COLORS.find((item) => item.flag === flag)
  if (system) {
    const extra = low !== 0 ? '; os bytes baixos do número não são usados (hipótese)' : ''
    return {
      ...base,
      representation: 'system',
      css: system.css,
      confidence: 'reference',
      label: system.label,
      reason: `cor do sistema desenhada com o padrão do Windows 10/11; no PowerBuilder depende do tema de quem executa${extra}`,
    }
  }
  return { ...base, representation: 'unknown', css: null, confidence: 'fallback', label: null, reason: 'cor especial sem correspondência conhecida' }
}

const INTEGER = /^\s*-?\d+\s*$/

/**
 * Resolve um atributo de cor. Ausente ou não traduzido: `css` nulo e motivo; quem desenha decide a
 * reserva pelo papel (`withFallback`).
 */
export function resolveColor(attr: LabAttr | null): ResolvedColor {
  if (!attr) return { raw: null, representation: 'missing', numeric: null, css: null, confidence: 'fallback', label: null, dynamic: false, reason: 'atributo ausente' }
  if (attr.reading === 'expression') {
    const parts = splitExpression(attr)
    const fallback = parts && INTEGER.test(parts.defaultValue) ? resolveColorNumber(Number.parseInt(parts.defaultValue, 10), attr.raw) : null
    return {
      raw: attr.raw,
      representation: 'expression',
      numeric: fallback?.numeric ?? null,
      css: fallback?.css ?? null,
      confidence: fallback ? fallback.confidence : 'fallback',
      label: fallback?.label ?? null,
      dynamic: true,
      reason: fallback
        ? 'cor dinâmica (expressão não avaliada): desenhada com o valor padrão declarado'
        : 'cor dinâmica (expressão não avaliada) sem valor padrão numérico',
    }
  }
  if (attr.reading === 'integer') return resolveColorNumber(Number.parseInt(attr.value, 10), attr.raw)
  return { raw: attr.raw, representation: 'unknown', numeric: null, css: null, confidence: 'fallback', label: null, dynamic: false, reason: 'valor de cor não numérico' }
}

/** Aplica a reserva do desenho a uma cor não traduzida (não a transparente). */
export function withFallback(color: ResolvedColor, fallbackCss: string, why: string): ResolvedColor {
  if (color.css !== null || color.representation === 'transparent') return color
  return { ...color, css: fallbackCss, confidence: 'fallback', reason: `${color.reason ?? 'sem cor'}; ${why}` }
}

export type BackgroundModeKind = 'opaque' | 'transparent' | 'missing' | 'dynamic' | 'unknown'

export interface ResolvedBackground {
  readonly mode: BackgroundModeKind
  readonly modeRaw: string | null
  readonly color: ResolvedColor
  /** O que pintar; `null` = fundo transparente. */
  readonly css: string | null
  /** O modo é hipótese (valor 2) ou não documentado. */
  readonly reason: string | null
}

/**
 * Fundo de um controle: `background.mode` e `background.color`. Modo 1 transparente
 * (documentado: a cor é ignorada); 0 opaco; 2 opaco pela constante do Windows GDI (hipótese).
 * Sem modo, o fundo é pintado só se a cor for traduzível (nada é inventado).
 */
export function resolveBackground(element: LabElement): ResolvedBackground {
  const modeAttr = findAttr(element.attrs, 'background.mode')
  const color = resolveColor(findAttr(element.attrs, 'background.color'))
  const modeRaw = modeAttr?.raw ?? null
  let mode: BackgroundModeKind = 'missing'
  let reason: string | null = null
  if (modeAttr) {
    if (modeAttr.reading === 'expression') {
      mode = 'dynamic'
      reason = 'modo de fundo definido por expressão, não avaliada: usado o padrão declarado'
      const parts = splitExpression(modeAttr)
      if (parts?.defaultValue.trim() === '1') return { mode, modeRaw, color, css: null, reason }
    } else if (modeAttr.reading === 'integer') {
      const value = Number.parseInt(modeAttr.value, 10)
      if (value === 1) return { mode: 'transparent', modeRaw, color, css: null, reason: null }
      if (value === 0) mode = 'opaque'
      else if (value === 2) {
        mode = 'opaque'
        reason = 'background.mode=2 lido como opaco (constante OPAQUE do Windows GDI; hipótese, a confirmar na V-04)'
      } else {
        mode = 'unknown'
        reason = `background.mode=${value} não documentado: fundo desenhado como opaco`
      }
    } else {
      mode = 'unknown'
      reason = 'background.mode não numérico: fundo desenhado como opaco'
    }
  }
  return { mode, modeRaw, color, css: color.css, reason }
}

/** Cor do texto (`color`) de Text, Column, Compute, Button e GroupBox. Ausente: preto. */
export function resolveTextColor(element: LabElement): ResolvedColor {
  return withFallback(resolveColor(findAttr(element.attrs, 'color')), '#000000', 'texto desenhado em preto')
}

/**
 * Fundo da folha: `datawindow(color=...)`. Ausente ou não traduzido: branco (o padrão do fundo
 * da janela no perfil de referência). Transparente sobre nada: branco também.
 */
export function resolvePaperColor(document: LabElement | null): ResolvedColor {
  const color = resolveColor(document ? findAttr(document.attrs, 'color') : null)
  if (color.representation === 'transparent') return { ...color, css: '#ffffff', reason: 'transparente sobre o fundo da folha: desenhado em branco' }
  return withFallback(color, '#ffffff', 'fundo desenhado em branco')
}

/** Fundo de uma banda (`color` da banda). Transparente, ausente ou não traduzido: não pinta (mostra a folha). */
export function resolveBandColor(band: LabElement | null): ResolvedColor {
  return resolveColor(band ? findAttr(band.attrs, 'color') : null)
}

/** Texto curto para o painel: “#rrggbb”, nome do sistema, transparente, dinâmico. */
export function describeColor(color: ResolvedColor): string {
  if (color.representation === 'missing') return 'não informada'
  const parts: string[] = []
  if (color.dynamic) parts.push('dinâmica')
  if (color.label) parts.push(color.label)
  else if (color.representation === 'rgb' || (color.representation === 'expression' && color.numeric !== null && color.numeric <= MAX_RGB)) {
    const { red, green, blue } = rgbParts(color.numeric!)
    parts.push(`RGB(${red}, ${green}, ${blue})`)
  } else if (color.css === null) parts.push('não traduzida')
  return parts.join(' · ')
}

export const CONFIDENCE_LABEL: Record<ColorConfidence, string> = {
  documented: 'conversão documentada',
  reference: 'perfil de referência (a confirmar na V-04)',
  hypothesis: 'hipótese',
  fallback: 'cor de reserva do desenho',
}
