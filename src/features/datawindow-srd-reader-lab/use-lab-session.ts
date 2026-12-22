import { useCallback, useRef, useState } from 'react'
import { loadSrd, type LabLoad } from './read/load'
import { checkFile, readFileBytes, type FileInfo } from './read/read-file'

/**
 * Estado da tela. O conteúdo do arquivo só existe aqui, na memória do componente: nada é
 * enviado, gravado ou posto na URL. Fechar ou trocar o arquivo descarta o resultado anterior.
 */
export type LabState =
  | { readonly phase: 'idle' }
  /** Seleção recusada antes da leitura: nome ou tamanho. */
  | { readonly phase: 'rejected'; readonly file: FileInfo | null; readonly reason: string }
  | { readonly phase: 'processing'; readonly file: FileInfo }
  /** `id` muda a cada abertura: a tela recomeça seleção e zoom. */
  | { readonly phase: 'done'; readonly id: number; readonly result: LabLoad }

export function useLabSession() {
  const [state, setState] = useState<LabState>({ phase: 'idle' })
  // Cada abertura recebe um número; um resultado que chega depois de outra abertura ou do
  // fechamento é descartado.
  const generation = useRef(0)

  const open = useCallback(async (files: readonly File[]) => {
    const current = ++generation.current
    if (files.length !== 1) {
      setState({ phase: 'rejected', file: null, reason: 'selecione um único arquivo .srd' })
      return
    }
    const [file] = files
    const info: FileInfo = { name: file.name, size: file.size }
    const check = checkFile(info)
    if (!check.ok) {
      setState({ phase: 'rejected', file: info, reason: check.reason })
      return
    }

    setState({ phase: 'processing', file: info })
    const read = await readFileBytes(file)
    if (current !== generation.current) return
    const result: LabLoad = read.ok ? loadSrd(info, read.bytes) : { status: 'read-error', file: info, reason: read.reason }
    setState({ phase: 'done', id: current, result })
  }, [])

  const close = useCallback(() => {
    generation.current++
    setState({ phase: 'idle' })
  }, [])

  return { state, open, close }
}
