import type { SrdItem, SrdTree } from '@/features/datawindow-editor/syntax'
import type { Geometry } from '../model/types'
import { nativeStep, type UnitScale } from '../rendering/units'
import { decodeInteger, encodeInteger, isIntegerRaw } from './codecs'
import { GROWABLE_BAND } from './layout'
import { attrIndexOf, attrRaw, bandOf, patchItems, readGeometry, setAttrAt } from './structure'

/**
 * Crescimento automático da banda Detail. Regra única, em unidades nativas,
 * usada por toda operação do editor (`use-editor.apply`) e pela prévia do arraste no desenho:
 *
 * - a altura do Detail precisa acomodar o elemento mais baixo **de todos** os controles com
 *   geometria literal na banda, mais a margem; nunca só o elemento movido;
 * - só cresce, e só quando a operação moveu, redimensionou ou criou um controle do Detail que
 *   passa da altura atual: subir controles ou mudar outra coisa não reduz nem mexe na banda;
 * - a altura só é reescrita quando é inteiro literal; expressão ou altura ausente ficam como estão
 *   (o desenho já estende a banda até o controle mais baixo nesse caso) e o motivo volta a quem chamou;
 * - outras bandas (cabeçalhos, rodapés, grupos) nunca são alteradas por esta regra.
 *
 * Não há convenção comprovada do PowerBuilder para a folga entre o último controle e o fim da
 * banda; a margem é uma convenção do editor, pequena e convertida pela camada de unidades
 * (`DETAIL_FIT_MARGIN_PX`, ver `detailFitMargin` no desenho e no editor).
 */

/** Folga visual abaixo do controle mais baixo, em pixels CSS a 100% (convertida para nativo). */
export const DETAIL_FIT_MARGIN_PX = 4

/** Margem em unidades nativas, pela conversão única da camada de unidades (mínimo 1 unidade). */
export function detailFitMargin(scale: UnitScale): number {
  return nativeStep(scale, 'y', DETAIL_FIT_MARGIN_PX)
}

/** Base inferior ocupada pela geometria (linhas: o maior Y dos dois pontos). */
export function bottomOf(geometry: Geometry): number {
  return geometry.kind === 'box' ? geometry.y + geometry.height : Math.max(geometry.y1, geometry.y2)
}

/** Altura necessária para `bottoms` com a margem; nunca menor que a atual. */
export function grownHeight(current: number, bottoms: Iterable<number>, margin: number): number {
  let lowest = -Infinity
  for (const bottom of bottoms) lowest = Math.max(lowest, bottom)
  if (lowest === -Infinity || lowest <= current) return current
  return Math.max(current, Math.ceil(lowest + margin))
}

export type DetailFit =
  | { readonly status: 'unchanged'; readonly tree: SrdTree }
  | { readonly status: 'grown'; readonly tree: SrdTree; readonly from: number; readonly to: number }
  /** Um controle passou do fim, mas a altura não é inteiro literal: nada foi gravado. */
  | { readonly status: 'not-literal'; readonly tree: SrdTree }

/**
 * Altura do Detail depois de uma mudança: `current` se nenhum dos controles tocados passa dela;
 * senão a necessária para todos os controles da banda (`bottoms`), mais a margem. Usada pela
 * gravação (`fitDetailBand`) e pela prévia do arraste (`DesignCanvas`).
 */
export function detailHeightFor(current: number, bottoms: readonly number[], touched: readonly number[], margin: number): number {
  if (touched.length === 0 || Math.max(...touched) <= current) return current
  return grownHeight(current, bottoms, margin)
}

function isDetail(item: SrdItem): boolean {
  return item.keyword.toLowerCase() === GROWABLE_BAND
}

function detailBottoms(tree: SrdTree): number[] {
  return tree.items.flatMap((item) => {
    const geometry = bandOf(item) === GROWABLE_BAND ? readGeometry(item) : null
    return geometry ? [bottomOf(geometry)] : []
  })
}

/**
 * Ajusta a altura do Detail em `after` (resultado de uma operação sobre `before`). Os controles
 * tocados são os do Detail cuja instrução mudou ou é nova; se nenhum passa da altura atual, ou se
 * a própria operação alterou a instrução do Detail (o usuário editou a banda), nada muda.
 */
export function fitDetailBand(before: SrdTree, after: SrdTree, margin: number): DetailFit {
  if (after === before) return { status: 'unchanged', tree: after }
  const detailIndex = after.items.findIndex(isDetail)
  if (detailIndex < 0) return { status: 'unchanged', tree: after }
  const detail = after.items[detailIndex]
  const previous = new Set(before.items)
  // Alteração feita na própria banda (altura pelo painel, por exemplo) é respeitada como veio.
  if (!previous.has(detail)) return { status: 'unchanged', tree: after }

  const bottoms: number[] = []
  const touched: number[] = []
  for (const item of after.items) {
    if (bandOf(item) !== GROWABLE_BAND) continue
    const geometry = readGeometry(item)
    if (geometry === null) continue
    const bottom = bottomOf(geometry)
    bottoms.push(bottom)
    if (!previous.has(item)) touched.push(bottom)
  }
  if (touched.length === 0) return { status: 'unchanged', tree: after }

  const raw = attrRaw(detail, 'height')
  if (raw === null || !isIntegerRaw(raw)) {
    // Sem altura literal, o desenho vai até o controle mais baixo: só avisa se a operação passou dessa extensão.
    const extent = Math.max(0, ...detailBottoms(before))
    return Math.max(...touched) > extent ? { status: 'not-literal', tree: after } : { status: 'unchanged', tree: after }
  }
  const current = Number.parseInt(decodeInteger(raw), 10)
  const next = detailHeightFor(current, bottoms, touched, margin)
  if (next === current) return { status: 'unchanged', tree: after }
  const encoded = encodeInteger(String(next), raw)
  if (!encoded.ok) return { status: 'not-literal', tree: after }
  const index = attrIndexOf(detail, 'height')
  const name = (detail.body as { attrs: readonly { name: string }[] }).attrs[index].name
  const tree = patchItems(after, [detail.key], (item) => setAttrAt(item, index, name, encoded.raw))
  return { status: 'grown', tree, from: current, to: next }
}
