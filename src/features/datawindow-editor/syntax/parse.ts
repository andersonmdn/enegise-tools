import { SrdSyntaxError } from './error'
import type { SrdAttr, SrdBody, SrdItem, SrdTree } from './types'

/**
 * Lê um texto SRD inteiro. Lança `SrdSyntaxError` se alguma parte não formar uma instrução;
 * nunca devolve uma árvore parcial.
 */
export function parse(source: string): SrdTree {
  return new Parser(source).parseTree()
}

/** Cabeçalho da exportação HEXASCII: o mesmo `$PBExportHeader$`, com "HA" na frente. */
const HEXASCII_HEADER = 'HA$PBExportHeader$'

class Parser {
  private readonly source: string
  private pos = 0

  constructor(source: string) {
    this.source = source
  }

  parseTree(): SrdTree {
    const items: SrdItem[] = []
    let lead = this.readSpace()
    while (!this.atEnd()) {
      const key = `i${items.length}`
      items.push({ key, lead, ...this.readInstruction() })
      lead = this.readSpace()
    }
    if (items.length === 0) this.fail('o texto está vazio', 0)
    return { items, tail: lead }
  }

  private readInstruction(): { keyword: string; body: SrdBody } {
    if (this.peek() === '$' || this.source.startsWith(HEXASCII_HEADER, this.pos)) {
      return this.readExportLine()
    }
    if (this.peek() === ')') this.fail('parêntese de fechamento sem abertura')

    const keyword = this.readName()
    if (keyword === '') this.failUnexpected('esperado o nome de uma instrução')
    if (keyword.toLowerCase() === 'release') return { keyword, body: this.readRelease() }
    return { keyword, body: this.readParenthesized() }
  }

  /**
   * `$PBExportHeader$...`, com ou sem "HA": vai até a quebra de linha, que fica para a
   * instrução seguinte.
   */
  private readExportLine(): { keyword: string; body: SrdBody } {
    const start = this.pos
    this.pos = this.source.indexOf('$', start) + 1
    const name = this.readName()
    if (name === '' || this.peek() !== '$') {
      this.fail('"$" só é aceito em linhas como $PBExportHeader$', start)
    }
    this.pos++
    const keyword = this.source.slice(start, this.pos)

    const textStart = this.pos
    while (!this.atEnd() && this.peek() !== '\r' && this.peek() !== '\n') this.pos++
    return { keyword, body: { kind: 'raw', text: this.source.slice(textStart, this.pos) } }
  }

  /**
   * ` 22;` ou ` 12.5;`, as formas vistas em arquivos exportados pelo PowerBuilder.
   * Só aceita número: um ";" esquecido não pode engolir as instruções seguintes.
   */
  private readRelease(): SrdBody {
    const start = this.pos
    this.readSpace()
    this.readDigits('esperado o número da versão')
    if (this.peek() === '.') {
      this.pos++
      this.readDigits('esperado um dígito depois do ponto da versão')
    }
    this.readSpace()
    if (this.peek() !== ';') this.failUnexpected('esperado ";" depois da versão')
    this.pos++
    return { kind: 'raw', text: this.source.slice(start, this.pos) }
  }

  private readDigits(expected: string): void {
    if (!isDigit(this.peek())) this.failUnexpected(expected)
    while (isDigit(this.peek())) this.pos++
  }

  private readParenthesized(): SrdBody {
    const start = this.pos
    this.readSpace()
    if (this.peek() !== '(') this.failUnexpected('esperado "(" depois do nome da instrução')
    const openAt = this.pos
    this.pos++

    if (this.isPositional()) {
      this.pos = openAt
      this.skipParentheses()
      return { kind: 'raw', text: this.source.slice(start, this.pos) }
    }

    const open = this.source.slice(start, this.pos)
    const attrs: SrdAttr[] = []
    for (;;) {
      const lead = this.readSpace()
      if (this.peek() === ')') {
        this.pos++
        return { kind: 'attrs', open, attrs, close: `${lead})` }
      }
      attrs.push(this.readAttribute(lead, openAt))
    }
  }

  /**
   * Conteúdo como `1,"a"`, `null, 2` ou `null null`, em vez de `nome=valor`.
   * Sem vírgula, só `null` é valor: `visible` e `visible x=1` têm um atributo a que falta o "=".
   * Só o começo decide; a posição de leitura não muda.
   */
  private isPositional(): boolean {
    const start = this.pos
    this.readSpace()
    const name = this.readName()
    if (name !== '') this.readSpace()
    const next = this.peek()
    this.pos = start
    if (name === 'null') return next !== '='
    if (name !== '') return next === ','
    return next !== '' && next !== ')' && next !== '='
  }

  private readAttribute(lead: string, openAt: number): SrdAttr {
    this.requireOpen(openAt)
    const name = this.readName()
    if (name === '') this.failUnexpected('esperado o nome de um atributo')

    const separatorStart = this.pos
    this.readSpace()
    this.requireOpen(openAt)
    if (this.peek() !== '=') this.failUnexpected('esperado "=" depois do nome do atributo')
    this.pos++
    this.readSpace()
    this.requireOpen(openAt)
    const separator = this.source.slice(separatorStart, this.pos)

    return { lead, name, separator, raw: this.readValue() }
  }

  private readValue(): string {
    const start = this.pos
    if (this.peek() === '"') this.skipString()
    else if (this.peek() === '(') this.skipParentheses()
    else this.skipBareValue()
    return this.source.slice(start, this.pos)
  }

  /** `yes`, `-10`, `char(10)`: até um espaço ou o parêntese que fecha a instrução. */
  private skipBareValue(): void {
    const start = this.pos
    while (!this.atEnd() && !isSpace(this.peek()) && this.peek() !== ')') {
      // `x= y="1"`: sem esta recusa, "y=..." seria lido como o valor de x
      if (this.peek() === '=') this.fail('"=" inesperado: atributo sem valor ou valor sem aspas')
      if (this.peek() === '"') this.skipString()
      else if (this.peek() === '(') this.skipParentheses()
      else this.pos++
    }
    if (this.pos === start) this.fail('atributo sem valor')
  }

  /** Texto entre aspas, que pode ter várias linhas. Dentro dele, `~` escapa o caractere seguinte. */
  private skipString(): void {
    const start = this.pos
    this.pos++
    while (!this.atEnd()) {
      const char = this.peek()
      this.pos++
      if (char === '"') return
      if (char === '~') this.pos++
    }
    this.fail('aspas não fechadas', start)
  }

  /** Iterativo, para que o aninhamento não seja limitado pela pilha de chamadas. */
  private skipParentheses(): void {
    const opened: number[] = []
    do {
      const char = this.peek()
      if (char === '') this.failUnclosed(opened[opened.length - 1])
      if (char === '"') {
        this.skipString()
        continue
      }
      if (char === '(') opened.push(this.pos)
      else if (char === ')') opened.pop()
      this.pos++
    } while (opened.length > 0)
  }

  private readSpace(): string {
    const start = this.pos
    while (isSpace(this.peek())) this.pos++
    return this.source.slice(start, this.pos)
  }

  /** Letra ou "_", seguida de letras, números, "_" e ".". Vazio se não houver um nome aqui. */
  private readName(): string {
    const start = this.pos
    if (isNameStart(this.peek())) {
      this.pos++
      while (isNameStart(this.peek()) || isDigit(this.peek()) || this.peek() === '.') this.pos++
    }
    return this.source.slice(start, this.pos)
  }

  /** Caractere atual, ou '' no fim do texto. */
  private peek(): string {
    return this.source.charAt(this.pos)
  }

  private atEnd(): boolean {
    return this.pos >= this.source.length
  }

  private requireOpen(openAt: number): void {
    if (this.atEnd()) this.failUnclosed(openAt)
  }

  private failUnclosed(openAt: number): never {
    this.fail('parêntese não fechado', openAt)
  }

  private failUnexpected(expected: string): never {
    const found = this.atEnd() ? 'fim do texto' : `caractere ${describe(this.source, this.pos)}`
    this.fail(`${found} inesperado; ${expected}`)
  }

  private fail(reason: string, offset = this.pos): never {
    throw new SrdSyntaxError(reason, this.source, offset)
  }
}

function isSpace(char: string): boolean {
  return char === ' ' || char === '\t' || char === '\r' || char === '\n'
}

function isDigit(char: string): boolean {
  return char >= '0' && char <= '9'
}

function isNameStart(char: string): boolean {
  return (char >= 'a' && char <= 'z') || (char >= 'A' && char <= 'Z') || char === '_'
}

/** Caracteres invisíveis, como BOM e nulo, aparecem pelo código. */
function describe(source: string, offset: number): string {
  const code = source.codePointAt(offset) ?? 0
  const char = String.fromCodePoint(code)
  const invisible = /[\p{C}\p{Z}]/u.test(char)
  return invisible ? `U+${code.toString(16).toUpperCase().padStart(4, '0')}` : `"${char}"`
}
