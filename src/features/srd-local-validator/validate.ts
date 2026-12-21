import { parse, print, SrdSyntaxError } from '@/features/datawindow-editor/syntax'

/**
 * Resultado da validação. Só traz contagens e posições: nenhum campo carrega texto do SRD,
 * nem a mensagem do parser, que pode citar o caractere encontrado.
 */
export type SrdValidation =
  | { readonly status: 'empty' }
  | {
      readonly status: 'valid'
      /** Instruções lidas pelo parser, como `text(...)`, `release 22;` ou `data(...)`. */
      readonly statements: number
      /** Instruções guardadas sem divisão: release, linhas `$PBExport...$` e valores posicionais. */
      readonly rawStatements: number
      /** Atributos `nome=valor`, guardados com o valor como está no texto. */
      readonly attributes: number
      /** `print(parse(texto)) === texto`, comparando strings. Não é comparação de bytes. */
      readonly textMatches: boolean
      /** Primeira posição diferente, quando `textMatches` é falso. */
      readonly firstDifference: TextPosition | null
      readonly elapsedMs: number
    }
  | {
      readonly status: 'invalid'
      /** Ausente quando o erro não veio do parser e não tem posição conhecida. */
      readonly position: TextPosition | null
      readonly elapsedMs: number
    }

export interface TextPosition {
  /** Começa em 1. CRLF, LF e CR isolado contam como uma quebra, como no parser. */
  readonly line: number
  /** Começa em 1 e conta unidades UTF-16, como o parser. */
  readonly column: number
}

/** Valida em memória: `parse`, `print` e comparação textual. Nunca lança e nunca registra o texto. */
export function validateSrd(text: string, now: () => number = () => performance.now()): SrdValidation {
  if (text.trim() === '') return { status: 'empty' }

  const start = now()
  try {
    const tree = parse(text)
    const printed = print(tree)
    const textMatches = printed === text
    let rawStatements = 0
    let attributes = 0
    for (const item of tree.items) {
      if (item.body.kind === 'raw') rawStatements++
      else attributes += item.body.attrs.length
    }
    return {
      status: 'valid',
      statements: tree.items.length,
      rawStatements,
      attributes,
      textMatches,
      firstDifference: textMatches ? null : positionAt(text, firstDifferentIndex(text, printed)),
      elapsedMs: now() - start,
    }
  } catch (error) {
    // A mensagem é descartada de propósito: ela pode conter um trecho do texto.
    const position =
      error instanceof SrdSyntaxError ? { line: error.line, column: error.column } : null
    return { status: 'invalid', position, elapsedMs: now() - start }
  }
}

function firstDifferentIndex(a: string, b: string): number {
  const length = Math.min(a.length, b.length)
  for (let i = 0; i < length; i++) if (a[i] !== b[i]) return i
  return length
}

/** Mesma contagem de `SrdSyntaxError`: CRLF, LF e CR isolado são uma quebra. */
function positionAt(source: string, offset: number): TextPosition {
  let line = 1
  let lineStart = 0
  for (let i = 0; i < offset; i++) {
    const char = source[i]
    if (char === '\n' || (char === '\r' && source[i + 1] !== '\n')) {
      line++
      lineStart = i + 1
    }
  }
  return { line, column: offset - lineStart + 1 }
}
