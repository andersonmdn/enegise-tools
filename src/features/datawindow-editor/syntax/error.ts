/** Texto que não forma um SRD. A mensagem já inclui a linha e a coluna. */
export class SrdSyntaxError extends Error {
  /** Começa em 1. CRLF, LF e CR isolado contam como uma quebra. */
  readonly line: number
  /**
   * Começa em 1 e conta unidades UTF-16, como os índices de string do JavaScript: `é` composto
   * e tabulação ocupam uma coluna; um emoji como 😀 ocupa duas. Não é a coluna visual nem a
   * posição em bytes, e pode diferir da mostrada por um editor de texto.
   */
  readonly column: number

  constructor(reason: string, source: string, offset: number) {
    const { line, column } = positionAt(source, offset)
    super(`Linha ${line}, coluna ${column}: ${reason}`)
    this.name = 'SrdSyntaxError'
    this.line = line
    this.column = column
  }
}

/** CRLF, LF e CR isolado contam como uma quebra. */
function positionAt(source: string, offset: number): { line: number; column: number } {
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
