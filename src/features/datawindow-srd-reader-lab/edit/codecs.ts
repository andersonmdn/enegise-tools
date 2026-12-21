import { parse } from '@/features/datawindow-editor/syntax'
import { unescape } from '../model/values'

/**
 * Conversão entre o valor mostrado no editor e o valor como fica no SRD (`raw`).
 *
 * Regra de segurança: um editor tipado só é oferecido quando a conversão de ida e volta devolve
 * exatamente o valor original (`encode(decode(raw)) === raw`). Senão, o atributo é editado como
 * texto bruto. Todo valor novo passa ainda por `checkRaw`, que usa o próprio parser.
 *
 * Nenhum valor é avaliado: expressões são só texto.
 */

export type CodecResult = { readonly ok: true; readonly raw: string } | { readonly ok: false; readonly error: string }

const INTEGER = /^-?\d+$/

function isQuoted(raw: string): boolean {
  return raw.length >= 2 && raw.startsWith('"') && raw.endsWith('"')
}

function ok(raw: string): CodecResult {
  return { ok: true, raw }
}

function error(message: string): CodecResult {
  return { ok: false, error: message }
}

/**
 * Confere se `raw` é aceito pelo parser como valor de `name`, sozinho e inteiro. Assim o valor
 * novo não pode fechar a instrução, criar outro atributo nem abrir aspas sem fechar.
 */
export function checkRaw(name: string, raw: string): CodecResult {
  if (raw === '') return error('o valor não pode ficar vazio')
  try {
    const tree = parse(`x(${name}=${raw} )`)
    const body = tree.items.length === 1 && tree.tail === '' ? tree.items[0].body : null
    if (!body || body.kind !== 'attrs' || body.attrs.length !== 1) return error('o valor formaria mais de um atributo')
    if (body.attrs[0].name !== name || body.attrs[0].raw !== raw) return error('o valor não forma um único valor')
    return ok(raw)
  } catch {
    return error('o parser não aceita este valor (aspas, parênteses ou espaços)')
  }
}

// ── Inteiro ──────────────────────────────────────────────────────────────────

/** `"10"` ou `10`. */
export function isIntegerRaw(raw: string): boolean {
  return INTEGER.test(isQuoted(raw) ? raw.slice(1, -1) : raw)
}

export function decodeInteger(raw: string): string {
  return isQuoted(raw) ? raw.slice(1, -1) : raw
}

/** Mantém a forma do original: com aspas continua com aspas. Não converte unidades. */
export function encodeInteger(input: string, originalRaw: string): CodecResult {
  const value = input.trim()
  if (!INTEGER.test(value)) return error('informe um número inteiro, sem casas decimais')
  return ok(isQuoted(originalRaw) ? `"${value}"` : value)
}

// ── Texto entre aspas ────────────────────────────────────────────────────────

/** Sequência de quebra usada pelo próprio valor: `~r~n`, `~n` ou, sem nenhuma, `~r~n`. */
function newlineEscape(originalRaw: string): string {
  if (originalRaw.includes('~r~n')) return '~r~n'
  if (originalRaw.includes('~n')) return '~n'
  return '~r~n'
}

function escapeText(value: string, newline: string): CodecResult {
  if (value.includes('\t')) return error('tabulação não é aceita neste campo; use o valor bruto')
  const normalized = value.replace(/\r\n?/g, '\n')
  const escaped = normalized.replace(/~/g, '~~').replace(/"/g, '~"').replace(/\n/g, newline)
  return ok(escaped)
}

export function decodeText(raw: string): string {
  return unescape(raw.slice(1, -1))
}

export function encodeText(value: string, originalRaw: string): CodecResult {
  const escaped = escapeText(value, newlineEscape(originalRaw))
  return escaped.ok ? ok(`"${escaped.raw}"`) : escaped
}

/** Texto entre aspas, sem `~t`, cuja ida e volta devolve o original. */
export function isFaithfulText(raw: string): boolean {
  if (!isQuoted(raw) || raw.slice(1, -1).includes('~t')) return false
  const back = encodeText(decodeText(raw).replace(/\r\n?/g, '\n'), raw)
  return back.ok && back.raw === raw
}

// ── Valor padrão + expressão (`"padrão~texpressão"`) ─────────────────────────

export interface Conditional {
  readonly defaultValue: string
  readonly expression: string
}

/** Divide no primeiro `~t` que não faz parte de outro escape. */
export function decodeConditional(raw: string): Conditional | null {
  if (!isQuoted(raw)) return null
  const inner = raw.slice(1, -1)
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] !== '~') continue
    if (inner[i + 1] === 't') return { defaultValue: unescape(inner.slice(0, i)), expression: unescape(inner.slice(i + 2)) }
    i++
  }
  return null
}

export function encodeConditional(value: Conditional, originalRaw: string): CodecResult {
  const newline = newlineEscape(originalRaw)
  const first = escapeText(value.defaultValue, newline)
  if (!first.ok) return first
  const second = escapeText(value.expression, newline)
  if (!second.ok) return second
  return ok(`"${first.raw}~t${second.raw}"`)
}

export function isFaithfulConditional(raw: string): boolean {
  const parts = decodeConditional(raw)
  if (!parts) return false
  const normalize = (text: string) => text.replace(/\r\n?/g, '\n')
  const back = encodeConditional({ defaultValue: normalize(parts.defaultValue), expression: normalize(parts.expression) }, raw)
  return back.ok && back.raw === raw
}

// ── Indicador 0/1 ────────────────────────────────────────────────────────────

export function isSwitchRaw(raw: string): boolean {
  return ['0', '1', '"0"', '"1"'].includes(raw)
}

export function decodeSwitch(raw: string): boolean {
  return decodeInteger(raw) === '1'
}

export function encodeSwitch(on: boolean, originalRaw: string): CodecResult {
  return encodeInteger(on ? '1' : '0', originalRaw)
}

// ── Valor bruto ──────────────────────────────────────────────────────────────

/**
 * O usuário digita o valor como fica no arquivo. Quebras de linha digitadas viram a quebra do
 * documento (`newline`); sem uma quebra única no documento, não são aceitas.
 */
export function encodeRaw(input: string, newline: string | null): CodecResult {
  const value = input.trim()
  if (/[\r\n]/.test(value)) {
    if (newline === null) return error('o documento não tem um único tipo de quebra de linha: quebras não são aceitas aqui')
    return ok(value.replace(/\r\n?|\n/g, newline))
  }
  return ok(value)
}
