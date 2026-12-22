import type { SelectMode } from './canvas-model'

/**
 * Seleção do editor: identidades das instruções (que nenhuma edição muda), a **referência**
 * (foco dos comandos: alças, alinhamento, propriedades individuais) e a âncora do Shift + clique.
 * Não entra no histórico.
 */
export interface Selection {
  readonly ids: readonly string[]
  readonly primary: string | null
  readonly anchor: string | null
}

export const EMPTY_SELECTION: Selection = { ids: [], primary: null, anchor: null }

export function single(id: string): Selection {
  return { ids: [id], primary: id, anchor: id }
}

/**
 * Próxima seleção para um clique. `order` é a ordem de navegação (controles por banda, como no
 * desenho); o intervalo do Shift só vale quando âncora e alvo estão nela.
 */
export function nextSelection(current: Selection, id: string, mode: SelectMode, order: readonly string[]): Selection {
  switch (mode) {
    case 'replace':
      return single(id)
    case 'toggle': {
      if (!current.ids.includes(id)) return { ids: [...current.ids, id], primary: id, anchor: id }
      const ids = current.ids.filter((item) => item !== id)
      const primary = current.primary === id ? (ids.at(-1) ?? null) : current.primary
      return { ids, primary, anchor: primary }
    }
    case 'range': {
      const anchor = current.anchor ?? current.primary
      const from = anchor ? order.indexOf(anchor) : -1
      const to = order.indexOf(id)
      if (from < 0 || to < 0) return single(id)
      const [low, high] = from <= to ? [from, to] : [to, from]
      return { ids: order.slice(low, high + 1), primary: id, anchor }
    }
  }
}

/** Seleção por área: substitui ou, com modificador, acrescenta. A referência passa ao primeiro novo. */
export function areaSelection(current: Selection, ids: readonly string[], additive: boolean): Selection {
  if (ids.length === 0) return additive ? current : EMPTY_SELECTION
  const merged = additive ? [...current.ids, ...ids.filter((id) => !current.ids.includes(id))] : [...ids]
  const primary = additive && current.primary ? current.primary : ids[0]
  return { ids: merged, primary, anchor: primary }
}

/** Remove da seleção o que deixou de existir (exclusão, desfazer), sem perder a referência viva. */
export function liveSelection(current: Selection, exists: (id: string) => boolean): Selection {
  const ids = current.ids.filter(exists)
  if (ids.length === current.ids.length) return current
  const primary = current.primary && exists(current.primary) ? current.primary : (ids.at(-1) ?? null)
  const anchor = current.anchor && exists(current.anchor) ? current.anchor : primary
  return { ids, primary, anchor }
}
