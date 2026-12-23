import { useCallback, useLayoutEffect, useMemo, useReducer, useRef } from 'react'
import { print, type SrdTree } from '@/features/datawindow-editor/syntax'
import { detailFitMargin, fitDetailBand } from './edit/band-fit'
import { prepareExport, type ExportResult, type OriginalSource } from './edit/export'
import { changeCount, compareTrees, patchItems, setAttrAt, StructureError, type StructureReport } from './edit/structure'
import { findAttrRaw, type AttrRef } from './edit/tree-edit'
import { adaptTree } from './model/adapt'
import type { LabDocument } from './model/types'
import type { LabLoad } from './read/load'
import { unitScale } from './rendering/units'

type Loaded = Extract<LabLoad, { status: 'loaded' }>

/**
 * Operação sobre o documento: função pura da árvore atual para a próxima. `mint` cria
 * identidades novas para instruções acrescentadas (`n1`, `n2`...), que nunca coincidem com as
 * do parser (`i1`...) nem se repetem na sessão. Lança `StructureError` para recusar.
 */
export type Operation = (tree: SrdTree, mint: () => string) => SrdTree

/**
 * Documento de trabalho do editor experimental.
 *
 * - **Original:** a árvore e o texto lidos do arquivo (`result.original`); nunca alterados.
 * - **Trabalho:** árvore nova a cada operação, com as instruções não tocadas compartilhadas.
 * - **Pilhas:** cada operação guarda a árvore de antes e a de depois. Como as árvores são
 *   imutáveis e compartilham o que não mudou, isso custa só as instruções tocadas, e desfazer
 *   ou refazer restaura exatamente o estado, com as mesmas identidades.
 *
 * Tudo fica na memória do componente: fechar ou trocar o arquivo descarta o estado.
 */
interface Change {
  readonly id: number
  readonly label: string
  readonly before: SrdTree
  readonly after: SrdTree
  /** Interação contínua (teclas mantidas pressionadas): operações do mesmo grupo viram uma só. */
  readonly group: string | null
}

interface EditorState {
  readonly tree: SrdTree
  readonly done: readonly Change[]
  readonly undone: readonly Change[]
  readonly nextId: number
  /** Próxima identidade de instrução acrescentada. */
  readonly nextKey: number
  /** Operação em que o documento estava na última exportação (0 = original); `null` = nunca. */
  readonly exportedAt: number | null
}

/** Limite de passos guardados, como previsto no doc 04 §6. */
const HISTORY_LIMIT = 200

type Action =
  | { readonly type: 'apply'; readonly label: string; readonly op: Operation; readonly group: string | null }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' }
  | { readonly type: 'restore'; readonly original: SrdTree }
  | { readonly type: 'exported' }

function currentId(state: EditorState): number {
  return state.done.at(-1)?.id ?? 0
}

function unchanged(a: SrdTree, b: SrdTree): boolean {
  return a === b || (a.tail === b.tail && a.items.length === b.items.length && a.items.every((item, index) => item === b.items[index]))
}

/** Executa a operação sobre a árvore; `null` se foi recusada. */
function run(state: EditorState, op: Operation): { tree: SrdTree; nextKey: number } | null {
  let key = state.nextKey
  try {
    const tree = op(state.tree, () => `n${key++}`)
    return { tree, nextKey: key }
  } catch {
    return null
  }
}

function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case 'apply': {
      const result = run(state, action.op)
      if (!result || unchanged(result.tree, state.tree)) return state
      const last = state.done.at(-1)
      // Mesma interação contínua: estende a última operação em vez de criar outra.
      if (action.group !== null && last?.group === action.group && state.undone.length === 0) {
        const merged: Change = { ...last, id: state.nextId, after: result.tree }
        return { ...state, tree: result.tree, done: [...state.done.slice(0, -1), merged], nextId: state.nextId + 1, nextKey: result.nextKey }
      }
      const change: Change = { id: state.nextId, label: action.label, before: state.tree, after: result.tree, group: action.group }
      // Uma alteração nova descarta o que podia ser refeito; uma exportação perdida nesse ramo deixa de valer.
      const exportedLost = state.exportedAt !== null && state.undone.some((undone) => undone.id === state.exportedAt)
      return {
        tree: result.tree,
        done: [...state.done, change].slice(-HISTORY_LIMIT),
        undone: [],
        nextId: state.nextId + 1,
        nextKey: result.nextKey,
        exportedAt: exportedLost ? null : state.exportedAt,
      }
    }
    case 'undo': {
      const change = state.done.at(-1)
      if (!change) return state
      return { ...state, tree: change.before, done: state.done.slice(0, -1), undone: [change, ...state.undone] }
    }
    case 'redo': {
      const [change, ...rest] = state.undone
      if (!change) return state
      return { ...state, tree: change.after, done: [...state.done, change], undone: rest }
    }
    case 'restore':
      return { ...state, tree: action.original, done: [], undone: [], exportedAt: null }
    case 'exported':
      return { ...state, exportedAt: currentId(state) }
  }
}

export type DocumentStatus =
  /** Igual ao arquivo importado. */
  | 'original'
  /** Há alterações que não estão em nenhum arquivo. */
  | 'modified'
  /** Igual ao último arquivo exportado. */
  | 'exported'

/** `notice`: a operação valeu, mas algo ficou de fora (por exemplo, a altura do Detail não é literal). */
export type CommitResult = { readonly ok: true; readonly notice?: string } | { readonly ok: false; readonly error: string }

const NOT_LITERAL_NOTICE =
  'a altura da banda Detail não é um número inteiro literal (expressão ou ausente) e não foi alterada; a banda é desenhada até o controle mais baixo'

const EMPTY_REPORT: StructureReport = { values: [], addedAttrs: [], removedItems: [], addedItems: [] }

export function useEditor(result: Loaded) {
  const original = result.original
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    tree: original.tree,
    done: [],
    undone: [],
    nextId: 1,
    nextKey: 1,
    exportedAt: null,
  }))
  // Último estado conhecido, para conferir a operação e devolver o erro antes de despachá-la.
  const latest = useRef(state)
  useLayoutEffect(() => {
    latest.current = state
  }, [state])

  // O documento inicial já foi montado na leitura; depois, cada árvore nova é lida de novo.
  const document: LabDocument = useMemo(
    () => (state.tree === original.tree ? result.document : adaptTree(state.tree, print(state.tree))),
    [state.tree, original.tree, result.document],
  )
  // Margem do crescimento do Detail na unidade do documento (a conversão é a da camada de unidades).
  const marginRef = useRef(detailFitMargin(unitScale(document.units)))
  useLayoutEffect(() => {
    marginRef.current = detailFitMargin(unitScale(document.units))
  }, [document.units])
  const report: StructureReport = useMemo(() => {
    const comparison = compareTrees(original.tree, state.tree)
    return comparison.ok ? comparison.report : EMPTY_REPORT
  }, [original.tree, state.tree])

  const id = currentId(state)
  const status: DocumentStatus = id === 0 ? 'original' : id === state.exportedAt ? 'exported' : 'modified'

  /**
   * Executa a operação como uma entrada do histórico. A operação é conferida antes sobre o
   * estado atual: se for recusada, nada muda e o motivo volta para quem chamou (transacional).
   */
  const apply = useCallback((label: string, op: Operation, group: string | null = null): CommitResult => {
    // Regra única de crescimento do Detail: vale para toda operação, na mesma entrada do histórico.
    const fitted: Operation = (tree, mint) => fitDetailBand(tree, op(tree, mint), marginRef.current).tree
    let key = latest.current.nextKey
    let notice: string | undefined
    try {
      const before = latest.current.tree
      const fit = fitDetailBand(before, op(before, () => `n${key++}`), marginRef.current)
      if (fit.status === 'not-literal') notice = NOT_LITERAL_NOTICE
    } catch (error) {
      return { ok: false, error: error instanceof StructureError ? error.message : 'operação recusada' }
    }
    dispatch({ type: 'apply', label, op: fitted, group })
    return notice ? { ok: true, notice } : { ok: true }
  }, [])

  /** Troca de valores de atributos existentes, validados pelo parser (caminho do painel). */
  const commit = useCallback(
    (label: string, sets: readonly { ref: AttrRef; name: string; after: string }[]): CommitResult =>
      apply(label, (tree) => {
        let next = tree
        for (const set of sets) next = patchItems(next, [set.ref.itemKey], (item) => setAttrAt(item, set.ref.attrIndex, set.name, set.after))
        return next
      }),
    [apply],
  )

  const source: OriginalSource = useMemo(
    () => ({
      text: original.text,
      tree: original.tree,
      encoding: result.decoding.encoding,
      bom: result.decoding.bom,
      lineEndings: result.decoding.lineEndings,
    }),
    [original, result.decoding],
  )

  const exportFile = useCallback((): ExportResult => prepareExport(source, state.tree), [source, state.tree])

  /** Valor do atributo no arquivo importado; `null` se não existia (incluído ou elemento novo). */
  const originalRaw = useCallback((ref: AttrRef) => findAttrRaw(original.tree, ref)?.raw ?? null, [original.tree])
  const originalKeys = useMemo(() => new Set(original.tree.items.map((item) => item.key)), [original.tree])
  /** Elemento acrescentado nesta sessão (duplicado ou criado). */
  const isNew = useCallback((elementId: string) => !originalKeys.has(elementId.split(':')[0]), [originalKeys])

  return {
    document,
    tree: state.tree,
    report,
    changes: changeCount(report),
    status,
    canUndo: state.done.length > 0,
    canRedo: state.undone.length > 0,
    undoLabel: state.done.at(-1)?.label ?? null,
    redoLabel: state.undone[0]?.label ?? null,
    apply,
    commit,
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    restore: useCallback(() => dispatch({ type: 'restore', original: original.tree }), [original.tree]),
    markExported: useCallback(() => dispatch({ type: 'exported' }), []),
    exportFile,
    originalRaw,
    isNew,
    /** Identidades que a próxima operação dará às instruções acrescentadas, na ordem. */
    peekKeys: useCallback((count: number) => Array.from({ length: count }, (_, index) => `n${latest.current.nextKey + index}`), []),
  }
}

export type Editor = ReturnType<typeof useEditor>
