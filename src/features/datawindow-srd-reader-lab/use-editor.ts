import { useCallback, useMemo, useReducer } from 'react'
import { print, type SrdTree } from '@/features/datawindow-editor/syntax'
import { checkRaw } from './edit/codecs'
import { prepareExport, type ExportResult, type OriginalSource } from './edit/export'
import { applyEdits, diffTrees, findAttrRaw, type AttrDiff, type AttrEdit, type AttrRef, type Change } from './edit/tree-edit'
import { adaptTree } from './model/adapt'
import type { LabDocument } from './model/types'
import type { LabLoad } from './read/load'

type Loaded = Extract<LabLoad, { status: 'loaded' }>

/**
 * Documento de trabalho do editor experimental.
 *
 * - **Original:** a árvore e o texto lidos do arquivo (`result.original`); nunca alterados.
 * - **Trabalho:** árvore nova a cada alteração, com as instruções não tocadas compartilhadas.
 * - **Pilhas:** cada operação guarda só as trocas de valor (antes/depois), não cópias do
 *   documento. Desfazer aplica o "antes"; refazer, o "depois".
 *
 * Tudo fica na memória do componente: fechar ou trocar o arquivo descarta o estado.
 */
interface EditorState {
  readonly tree: SrdTree
  readonly done: readonly Change[]
  readonly undone: readonly Change[]
  readonly nextId: number
  /** Operação em que o documento estava na última exportação (0 = original); `null` = nunca. */
  readonly exportedAt: number | null
}

type Action =
  | { readonly type: 'commit'; readonly label: string; readonly sets: readonly { readonly ref: AttrRef; readonly after: string }[] }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' }
  | { readonly type: 'restore'; readonly original: SrdTree }
  | { readonly type: 'exported' }

function currentId(state: EditorState): number {
  return state.done.at(-1)?.id ?? 0
}

function reducer(state: EditorState, action: Action): EditorState {
  switch (action.type) {
    case 'commit': {
      const edits: AttrEdit[] = []
      for (const { ref, after } of action.sets) {
        const attr = findAttrRaw(state.tree, ref)
        if (!attr || attr.raw === after) continue
        edits.push({ ref, name: attr.name, before: attr.raw, after })
      }
      if (edits.length === 0) return state
      const change: Change = { id: state.nextId, label: action.label, edits }
      // Uma alteração nova descarta o que podia ser refeito; uma exportação perdida nesse ramo deixa de valer.
      const exportedLost = state.exportedAt !== null && state.undone.some((undone) => undone.id === state.exportedAt)
      return {
        tree: applyEdits(state.tree, edits, 'after'),
        done: [...state.done, change],
        undone: [],
        nextId: state.nextId + 1,
        exportedAt: exportedLost ? null : state.exportedAt,
      }
    }
    case 'undo': {
      const change = state.done.at(-1)
      if (!change) return state
      return { ...state, tree: applyEdits(state.tree, change.edits, 'before'), done: state.done.slice(0, -1), undone: [change, ...state.undone] }
    }
    case 'redo': {
      const [change, ...rest] = state.undone
      if (!change) return state
      return { ...state, tree: applyEdits(state.tree, change.edits, 'after'), done: [...state.done, change], undone: rest }
    }
    case 'restore':
      return { tree: action.original, done: [], undone: [], nextId: state.nextId, exportedAt: null }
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

export type CommitResult = { readonly ok: true } | { readonly ok: false; readonly error: string }

export function useEditor(result: Loaded) {
  const original = result.original
  const [state, dispatch] = useReducer(reducer, undefined, () => ({
    tree: original.tree,
    done: [],
    undone: [],
    nextId: 1,
    exportedAt: null,
  }))

  // O documento inicial já foi montado na leitura; depois, cada árvore nova é lida de novo.
  const document: LabDocument = useMemo(
    () => (state.tree === original.tree ? result.document : adaptTree(state.tree, print(state.tree))),
    [state.tree, original.tree, result.document],
  )
  const diffs: readonly AttrDiff[] = useMemo(() => {
    const diff = diffTrees(original.tree, state.tree)
    return diff.ok ? diff.diffs : []
  }, [original.tree, state.tree])

  const id = currentId(state)
  const status: DocumentStatus = id === 0 ? 'original' : id === state.exportedAt ? 'exported' : 'modified'

  /** Valida cada valor novo com o parser antes de entrar no histórico. */
  const commit = useCallback((label: string, sets: readonly { ref: AttrRef; name: string; after: string }[]): CommitResult => {
    for (const set of sets) {
      const check = checkRaw(set.name, set.after)
      if (!check.ok) return { ok: false, error: check.error }
    }
    dispatch({ type: 'commit', label, sets })
    return { ok: true }
  }, [])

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

  /** Valor do atributo no arquivo importado. */
  const originalRaw = useCallback((ref: AttrRef) => findAttrRaw(original.tree, ref)?.raw ?? null, [original.tree])

  return {
    document,
    diffs,
    status,
    canUndo: state.done.length > 0,
    canRedo: state.undone.length > 0,
    undoLabel: state.done.at(-1)?.label ?? null,
    redoLabel: state.undone[0]?.label ?? null,
    commit,
    undo: useCallback(() => dispatch({ type: 'undo' }), []),
    redo: useCallback(() => dispatch({ type: 'redo' }), []),
    restore: useCallback(() => dispatch({ type: 'restore', original: original.tree }), [original.tree]),
    markExported: useCallback(() => dispatch({ type: 'exported' }), []),
    exportFile,
    originalRaw,
  }
}

export type Editor = ReturnType<typeof useEditor>
