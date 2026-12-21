/** Zoom do desenho: as dimensões do modelo nunca mudam, só a escala da tela. */

export const ZOOM_STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]
export const MIN_ZOOM = ZOOM_STEPS[0]
export const MAX_ZOOM = ZOOM_STEPS[ZOOM_STEPS.length - 1]

export function stepZoom(current: number, direction: 1 | -1): number {
  const next =
    direction > 0
      ? ZOOM_STEPS.find((value) => value > current + 0.001)
      : [...ZOOM_STEPS].reverse().find((value) => value < current - 0.001)
  return next ?? current
}

/** Largura da faixa de bandas e da régua vertical, à esquerda da folha. */
export const GUTTER = 104
/** Espaço livre à direita da folha e borda da sombra. */
export const PAPER_MARGIN = 18

/** Faz a folha caber na largura disponível, sem ampliar além de 100%. Sem medida, 100%. */
export function fitZoom(available: number, width: number): number {
  if (available <= 0) return 1
  return Math.min(Math.max(available / width, MIN_ZOOM), 1)
}
