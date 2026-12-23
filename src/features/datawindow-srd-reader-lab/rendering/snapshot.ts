/**
 * Imagem PNG do desenho, gerada inteiramente na aba: o nó da folha é copiado com os estilos
 * calculados embutidos, posto num SVG (`foreignObject`) que vira uma imagem `data:` local e é
 * pintado num `<canvas>`. Nenhum recurso externo é carregado: estilos com `url(` são descartados,
 * e o desenho não tem imagens (o Bitmap é só uma caixa). Nada é enviado nem gravado.
 */

/** Propriedades copiadas do estilo calculado; o resto não afeta a folha. */
const PROPERTIES = [
  'display',
  'position',
  'left',
  'top',
  'right',
  'bottom',
  'width',
  'height',
  'min-width',
  'max-height',
  'box-sizing',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'margin-left',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'border-top-style',
  'border-right-style',
  'border-bottom-style',
  'border-left-style',
  'border-top-color',
  'border-right-color',
  'border-bottom-color',
  'border-left-color',
  'border-top-left-radius',
  'border-top-right-radius',
  'border-bottom-right-radius',
  'border-bottom-left-radius',
  'box-shadow',
  'background-color',
  'background-image',
  'background-size',
  'color',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'line-height',
  'text-align',
  'text-decoration-line',
  'white-space',
  'word-break',
  'overflow-wrap',
  'overflow',
  'align-items',
  'justify-content',
  'flex-direction',
  'flex-grow',
  'flex-shrink',
  'flex-basis',
  'gap',
  'align-content',
  'grid-template-columns',
  'transform',
  'transform-origin',
  'opacity',
  'z-index',
  'visibility',
] as const

/** Atributos SVG que desenham a linha; os demais são descartados. */
const SVG_ATTRIBUTES = new Set(['width', 'height', 'x1', 'y1', 'x2', 'y2', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-opacity', 'overflow', 'xmlns'])

/** Limites práticos dos navegadores para um `<canvas>`. */
export const MAX_CANVAS_SIDE = 16384
export const MAX_CANVAS_AREA = 16384 * 8192

export interface SnapshotSize {
  readonly width: number
  readonly height: number
  /** Pixels da imagem por pixel CSS. */
  readonly ratio: number
  /** A escala pedida foi reduzida para caber nos limites do navegador. */
  readonly reduced: boolean
}

/** Escala da imagem: a pedida, reduzida só o necessário para caber no canvas. */
export function snapshotSize(width: number, height: number, requested: number): SnapshotSize {
  const w = Math.max(1, Math.ceil(width))
  const h = Math.max(1, Math.ceil(height))
  const bySide = Math.min(MAX_CANVAS_SIDE / w, MAX_CANVAS_SIDE / h)
  const byArea = Math.sqrt(MAX_CANVAS_AREA / (w * h))
  const ratio = Math.min(requested, bySide, byArea)
  return { width: w, height: h, ratio, reduced: ratio < requested - 1e-9 }
}

/** Cópia do nó com os estilos calculados em `style`, sem classes, identificadores nem eventos. */
export function inlineClone(source: Element): Element {
  const clone = source.cloneNode(false) as Element
  for (const name of [...clone.getAttributeNames()]) {
    const keep = source instanceof SVGElement ? SVG_ATTRIBUTES.has(name) : false
    if (!keep) clone.removeAttribute(name)
  }
  // O `<svg>` externo é uma caixa do layout (posição e tamanho vêm de classes); os elementos
  // internos desenham pelos atributos.
  if (!(source instanceof SVGElement) || source instanceof SVGSVGElement) {
    const computed = getComputedStyle(source)
    const declarations: string[] = []
    for (const property of PROPERTIES) {
      const value = computed.getPropertyValue(property)
      if (!value || /(?:url|image-set|src)\(/i.test(value)) continue
      declarations.push(`${property}:${value}`)
    }
    clone.setAttribute('style', declarations.join(';'))
  }
  for (const child of source.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) clone.append(child.cloneNode(false))
    else if (child.nodeType === Node.ELEMENT_NODE) clone.append(inlineClone(child as Element))
  }
  return clone
}

/** SVG autocontido com a cópia da folha. */
export function snapshotSvg(node: HTMLElement, width: number, height: number): string {
  const clone = inlineClone(node) as HTMLElement
  clone.style.setProperty('left', '0px')
  clone.style.setProperty('top', '0px')
  clone.style.setProperty('margin', '0')
  clone.style.setProperty('box-shadow', 'none')
  const body = new XMLSerializer().serializeToString(clone)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject x="0" y="0" width="${width}" height="${height}">${body}</foreignObject></svg>`
}

export type SnapshotResult =
  | { readonly ok: true; readonly blob: Blob; readonly size: SnapshotSize }
  | { readonly ok: false; readonly reason: string }

/** PNG do nó, no tamanho dele multiplicado por `requested` (limitado pelo navegador). */
export async function snapshotPng(node: HTMLElement, requested: number): Promise<SnapshotResult> {
  const size = snapshotSize(node.offsetWidth, node.offsetHeight, requested)
  let svg: string
  try {
    svg = snapshotSvg(node, size.width, size.height)
  } catch {
    return { ok: false, reason: 'não foi possível preparar o desenho para a imagem' }
  }
  const picture = new Image()
  const loaded = new Promise<boolean>((resolve) => {
    picture.onload = () => resolve(true)
    picture.onerror = () => resolve(false)
  })
  picture.decoding = 'sync'
  // Imagem local, montada acima; nenhum endereço de rede.
  picture.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  if (!(await loaded)) return { ok: false, reason: 'o navegador não conseguiu montar a imagem do desenho' }
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(size.width * size.ratio))
  canvas.height = Math.max(1, Math.floor(size.height * size.ratio))
  const context = canvas.getContext('2d')
  if (!context) return { ok: false, reason: 'o navegador não ofereceu um canvas para desenhar' }
  try {
    context.scale(size.ratio, size.ratio)
    context.drawImage(picture, 0, 0)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) return { ok: false, reason: 'o navegador não gerou o arquivo PNG' }
    return { ok: true, blob, size }
  } catch {
    // Alguns navegadores bloqueiam a leitura de canvas com SVG `foreignObject`.
    return { ok: false, reason: 'este navegador bloqueia a geração de imagem a partir do desenho; use Imprimir e salve como PDF' }
  } finally {
    canvas.width = 0
    canvas.height = 0
  }
}
