import { parse, SrdSyntaxError, type SrdTree } from '@/features/datawindow-editor/syntax'
import { adaptTree } from '../model/adapt'
import type { LabDocument } from '../model/types'
import { decodeSrdBytes, type LineEndings, type SrdEncoding } from './decode'
import type { FileInfo } from './read-file'

/**
 * Bytes → decodificação → parser → adaptador. Função pura e síncrona: nunca lança, nunca
 * registra nada. Um documento só é entregue se o parser aceitou o texto inteiro.
 */

export interface DecodingInfo {
  readonly encoding: SrdEncoding
  readonly bom: boolean
  readonly lineEndings: LineEndings
  /** Caracteres do texto decodificado, sem o BOM. */
  readonly characters: number
}

export interface SyntaxFailure {
  readonly line: number | null
  readonly column: number | null
  /** Mensagem do parser. Pode citar um caractere do arquivo; fica só na tela. */
  readonly message: string
  /** Explicação quando o erro coincide com uma forma conhecida que a gramática não aceita. */
  readonly parserLimit: string | null
}

/** Duração de cada etapa neste navegador, em milissegundos. Só para diagnóstico na tela. */
export interface LoadTimings {
  readonly decode: number
  readonly parse: number
  readonly adapt: number
}

export type LabLoad =
  | { readonly status: 'read-error'; readonly file: FileInfo; readonly reason: string }
  | {
      readonly status: 'encoding-error'
      readonly file: FileInfo
      readonly reason: string
      readonly encoding: SrdEncoding | null
      readonly bom: boolean
    }
  | { readonly status: 'empty'; readonly file: FileInfo; readonly decoding: DecodingInfo | null }
  | { readonly status: 'syntax-error'; readonly file: FileInfo; readonly decoding: DecodingInfo; readonly error: SyntaxFailure }
  | {
      readonly status: 'loaded'
      readonly file: FileInfo
      readonly decoding: DecodingInfo
      readonly document: LabDocument
      readonly timings: LoadTimings
      /**
       * Documento original, só em memória: texto decodificado (sem BOM) e árvore do parser.
       * Nunca é alterado; a edição trabalha sobre uma cópia.
       */
      readonly original: { readonly text: string; readonly tree: SrdTree }
    }

export function loadSrd(file: FileInfo, bytes: Uint8Array): LabLoad {
  if (bytes.length === 0) return { status: 'empty', file, decoding: null }

  let started = performance.now()
  const decoded = decodeSrdBytes(bytes)
  const decodeTime = performance.now() - started
  if (!decoded.ok) {
    return { status: 'encoding-error', file, reason: decoded.reason, encoding: decoded.encoding, bom: decoded.bom }
  }

  const decoding: DecodingInfo = {
    encoding: decoded.encoding,
    bom: decoded.bom,
    lineEndings: decoded.lineEndings,
    characters: decoded.text.length,
  }
  if (decoded.text.trim() === '') return { status: 'empty', file, decoding }

  let tree
  started = performance.now()
  try {
    tree = parse(decoded.text)
  } catch (error) {
    return { status: 'syntax-error', file, decoding, error: describeFailure(error, decoded.text) }
  }
  const parseTime = performance.now() - started

  try {
    started = performance.now()
    const document = adaptTree(tree, decoded.text)
    const timings = { decode: decodeTime, parse: parseTime, adapt: performance.now() - started }
    return { status: 'loaded', file, decoding, document, timings, original: { text: decoded.text, tree } }
  } catch {
    // Falha do próprio laboratório, não do parser: nada parcial é mostrado.
    return {
      status: 'syntax-error',
      file,
      decoding,
      error: {
        line: null,
        column: null,
        message: 'O parser aceitou o texto, mas o laboratório não conseguiu montar a visualização.',
        parserLimit: null,
      },
    }
  }
}

function describeFailure(error: unknown, text: string): SyntaxFailure {
  if (!(error instanceof SrdSyntaxError)) {
    return { line: null, column: null, message: 'Erro inesperado ao interpretar o texto.', parserLimit: null }
  }
  return {
    line: error.line,
    column: error.column,
    message: error.message,
    parserLimit: knownLimit(text, error.line, error.column),
  }
}

/**
 * `header[1](...)`, forma das bandas de Crosstab, é recusada pela gramática atual (congelada até
 * haver fixture real). Só aponta a coincidência: não afirma que o arquivo é uma Crosstab.
 */
function knownLimit(text: string, line: number, column: number): string | null {
  const offset = offsetOf(text, line, column)
  if (offset === null || offset === 0 || text[offset] !== '[' || !/[A-Za-z0-9_.]/.test(text[offset - 1])) return null
  return 'O erro está num "[" logo depois de um nome, como em header[1](...), forma usada pelas bandas de Crosstab. A gramática atual ainda não aceita essa forma: é uma limitação conhecida do parser, não necessariamente um defeito do arquivo.'
}

function offsetOf(text: string, line: number, column: number): number | null {
  let current = 1
  let lineStart = 0
  for (let i = 0; i < text.length && current < line; i++) {
    if (text[i] === '\n' || (text[i] === '\r' && text[i + 1] !== '\n')) {
      current++
      lineStart = i + 1
    }
  }
  if (current !== line) return null
  const offset = lineStart + column - 1
  return offset < text.length ? offset : null
}
