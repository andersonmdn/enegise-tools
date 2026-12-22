import type { LabAttr, SourceSpan, ValueReading } from './types'

/**
 * Leitura de valores para exibição. Nada é avaliado: expressões ficam como texto, e o valor
 * original (`raw`) é sempre preservado ao lado.
 */
export function readAttr(name: string, raw: string, span: SourceSpan | null = null): LabAttr {
  return { name, raw, ...readValue(raw), span }
}

const INTEGER = /^-?\d+$/

function readValue(raw: string): { reading: ValueReading; value: string } {
  if (raw.startsWith('(')) return { reading: 'composite', value: raw }
  if (raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')) {
    const inner = raw.slice(1, -1)
    if (INTEGER.test(inner)) return { reading: 'integer', value: inner }
    if (inner.includes('~t')) return { reading: 'expression', value: unescape(inner) }
    return { reading: 'text', value: unescape(inner) }
  }
  if (INTEGER.test(raw)) return { reading: 'integer', value: raw }
  return { reading: 'literal', value: raw }
}

/** `~"`, `~~`, `~'`, `~t`, `~r`, `~n`. Outros escapes, como `~h41`, ficam como estão. */
export function unescape(text: string): string {
  return text.replace(/~(["~'trn])/g, (_match, char: string) => {
    switch (char) {
      case 't':
        return '\t'
      case 'r':
        return '\r'
      case 'n':
        return '\n'
      default:
        return char
    }
  })
}

export function findAttr(attrs: readonly LabAttr[] | null, name: string): LabAttr | null {
  if (!attrs) return null
  const lower = name.toLowerCase()
  return attrs.find((attr) => attr.name.toLowerCase() === lower) ?? null
}

export type IntegerRead =
  | { readonly status: 'ok'; readonly value: number }
  | { readonly status: 'missing' }
  | { readonly status: 'not-integer'; readonly reading: ValueReading }

/** Inteiro literal do atributo. Expressões e outros valores não são convertidos. */
export function integerAttr(attrs: readonly LabAttr[] | null, name: string): IntegerRead {
  const attr = findAttr(attrs, name)
  if (!attr) return { status: 'missing' }
  if (attr.reading !== 'integer') return { status: 'not-integer', reading: attr.reading }
  return { status: 'ok', value: Number.parseInt(attr.value, 10) }
}

/** Texto do atributo para legenda. Expressões e valores compostos não viram legenda. */
export function textAttr(attrs: readonly LabAttr[] | null, name: string): string | null {
  const attr = findAttr(attrs, name)
  if (!attr) return null
  if (attr.reading === 'text' || attr.reading === 'literal' || attr.reading === 'integer') return attr.value
  return null
}

/**
 * Valor com `~t`: o texto antes do primeiro `~t` (fora de outro escape, como `~~t`) é o valor
 * padrão e o resto é a expressão. Só separa o texto para exibir; a expressão não é avaliada.
 */
export function splitExpression(attr: LabAttr): { defaultValue: string; expression: string } | null {
  if (attr.reading !== 'expression') return null
  const inner = attr.raw.slice(1, -1)
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] !== '~') continue
    if (inner[i + 1] === 't') return { defaultValue: unescape(inner.slice(0, i)), expression: unescape(inner.slice(i + 2)) }
    i++
  }
  return null
}

/** Marca `$$HEX` de exportação HEXASCII. Só detecta: o conteúdo não é decodificado (V-05). */
export function hasHexMarker(text: string): boolean {
  return text.includes('$$HEX')
}
