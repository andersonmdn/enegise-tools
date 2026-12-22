import type { Geometry, LabBand, LabElement } from '../model/types'

/** Tipos e funções do desenho usados também pela área de trabalho e pela árvore. */

/** Como um clique muda a seleção. */
export type SelectMode = 'replace' | 'toggle' | 'range'

export function selectModeOf(event: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }): SelectMode {
  if (event.ctrlKey || event.metaKey) return 'toggle'
  if (event.shiftKey) return 'range'
  return 'replace'
}

export type CreateKind = 'text' | 'line' | 'rectangle'

/**
 * Ponto inicial e, se o usuário arrastou, ponto final, em unidades nativas relativas à banda.
 * Sem arraste, quem cria usa o tamanho do modelo.
 */
export interface CreateShape {
  readonly x: number
  readonly y: number
  readonly x2: number | null
  readonly y2: number | null
}

/** Sem altura no SRD, a banda vai até o controle mais baixo; o diagnóstico avisa. */
export function bandHeight(band: LabBand, elementsById: ReadonlyMap<string, LabElement>): number {
  if (band.height !== null) return band.height
  const drawn = band.elementIds.map((id) => elementsById.get(id)?.geometry).filter((g): g is Geometry => !!g)
  return Math.max(0, ...drawn.map(bottomOf))
}

function bottomOf(geometry: Geometry): number {
  return geometry.kind === 'box' ? geometry.y + geometry.height : Math.max(geometry.y1, geometry.y2)
}

/** Controles com geometria literal podem ser movidos; tipos sem representação, não. */
export function isMovable(element: LabElement): boolean {
  return element.category === 'control' && element.geometry !== null
}
