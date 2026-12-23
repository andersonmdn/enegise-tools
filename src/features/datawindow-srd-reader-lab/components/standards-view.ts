import type { FindingStatus } from '../standards/analyze'
import type { Editor } from '../use-editor'

type SrdTree = Editor['tree']

/**
 * Estado de apresentação da janela de Padrões, guardado pelo editor enquanto o documento está
 * aberto: fechar e reabrir a janela não perde marcações, busca, filtros nem o item em detalhe.
 * Só apresentação; nada disso sai da memória da aba.
 */
export interface StandardsView {
  /** Recomendações marcadas, válidas para a árvore em que foram marcadas (outra edição as descarta). */
  readonly picked: { readonly tree: SrdTree | null; readonly ids: ReadonlySet<string> }
  /** Item em detalhe: `general`, `new` ou `column:<nome>`. */
  readonly active: string | null
  readonly query: string
  readonly status: FindingStatus | null
  /** Categoria de campo; `__none` = sem classificação. */
  readonly category: string
  readonly safeOnly: boolean
  /** Regras conformes e não aplicáveis também nos detalhes. */
  readonly showAll: boolean
  readonly filtersOpen: boolean
  readonly newField: number | null
  readonly outcome: string | null
}

export const INITIAL_STANDARDS_VIEW: StandardsView = {
  picked: { tree: null, ids: new Set() },
  active: null,
  query: '',
  status: null,
  category: '',
  safeOnly: false,
  showAll: false,
  filtersOpen: false,
  newField: null,
  outcome: null,
}

/** Desfazer e Refazer do editor, também oferecidos dentro da janela. */
export interface UndoRedo {
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly undoLabel: string | null
  readonly redoLabel: string | null
  readonly onUndo: () => void
  readonly onRedo: () => void
}
