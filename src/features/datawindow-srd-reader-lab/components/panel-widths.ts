/**
 * Larguras das laterais do editor (estrutura à esquerda, detalhes à direita), em pixels CSS.
 * Só a apresentação: nenhum dado do documento entra aqui. O desenho fica com o espaço restante.
 */

export interface PanelWidths {
  readonly tree: number
  readonly details: number
}

/** Larguras iniciais: as mesmas de antes do redimensionamento (w-64 e w-80). */
export const DEFAULT_PANEL_WIDTHS: PanelWidths = { tree: 256, details: 320 }

/** Mínimos que mantêm a navegação, as propriedades e o desenho utilizáveis. */
export const PANEL_MIN = { tree: 190, details: 270 } as const
export const CANVAS_MIN = 480
/** Nenhuma lateral passa desta fração da área de trabalho. */
export const MAX_SHARE = { tree: 0.4, details: 0.45 } as const

export interface PanelBounds {
  readonly min: number
  readonly max: number
  readonly width: number
}

type Open = { readonly tree: boolean; readonly details: boolean }

/**
 * Limites e largura efetiva de cada lateral aberta ao lado do desenho, para a largura atual da área
 * de trabalho.
 *
 * - A largura pedida é preservada e só é contida na exibição: ao alargar a janela de novo, volta.
 * - O máximo de cada lateral é o espaço que sobra com o desenho em `CANVAS_MIN` e a outra lateral
 *   na largura em que está: arrastar uma para no limite do desenho, sem empurrar a outra.
 * - Nenhuma passa de uma fração da área de trabalho (`MAX_SHARE`).
 * - Se a janela estreitar e as duas não couberem, cada uma cede ao desenho na proporção do que tem
 *   acima do mínimo (abaixo dos mínimos, o editor já passa a abrir os painéis por cima do desenho).
 */
export function panelBounds(workspace: number, requested: PanelWidths, open: Open): { readonly tree: PanelBounds; readonly details: PanelBounds } {
  const cap = (panel: keyof PanelWidths) => (workspace ? Math.max(PANEL_MIN[panel], Math.floor(workspace * MAX_SHARE[panel])) : Infinity)
  let tree = clamp(requested.tree, PANEL_MIN.tree, cap('tree'))
  let details = clamp(requested.details, PANEL_MIN.details, cap('details'))
  if (!workspace) {
    // Antes da primeira medição (ou sem layout, como no jsdom): as larguras pedidas.
    return {
      tree: { min: PANEL_MIN.tree, max: Math.max(tree, PANEL_MIN.tree * 3), width: tree },
      details: { min: PANEL_MIN.details, max: Math.max(details, PANEL_MIN.details * 3), width: details },
    }
  }
  const room = Math.max(0, workspace - CANVAS_MIN)
  const used = (open.tree ? tree : 0) + (open.details ? details : 0)
  if (used > room) {
    const slackTree = open.tree ? tree - PANEL_MIN.tree : 0
    const slackDetails = open.details ? details - PANEL_MIN.details : 0
    const excess = Math.min(used - room, slackTree + slackDetails)
    if (excess > 0) {
      const fromTree = Math.min(slackTree, Math.ceil((excess * slackTree) / (slackTree + slackDetails)))
      tree -= fromTree
      details -= Math.min(slackDetails, excess - fromTree)
    }
  }
  const max = (panel: keyof PanelWidths, otherWidth: number, otherOpen: boolean) =>
    Math.max(PANEL_MIN[panel], Math.min(cap(panel), room - (otherOpen ? otherWidth : 0)))
  const treeMax = max('tree', details, open.details)
  const detailsMax = max('details', tree, open.tree)
  return {
    tree: { min: PANEL_MIN.tree, max: treeMax, width: Math.min(tree, treeMax) },
    details: { min: PANEL_MIN.details, max: detailsMax, width: Math.min(details, detailsMax) },
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.round(Math.min(max, Math.max(min, value)))
}
