import { encodeText, type CodecResult } from '../edit/codecs'
import type { MessageTemplate, ParamType, TemplateKind, ValidationTemplate } from './profile'

/**
 * Montagem de Validation Expression e Validation Message a partir dos modelos do perfil. Tudo é
 * texto: nada é avaliado nem interpretado. Os parâmetros são conferidos pela forma, para que o
 * valor informado não altere a estrutura da expressão.
 */

export type BuildResult = { readonly ok: true; readonly text: string } | { readonly ok: false; readonly error: string }

const PARAM_FORMS: Record<ParamType, { readonly test: RegExp; readonly hint: string }> = {
  number: { test: /^-?\d+(\.\d+)?$/, hint: 'um número (ponto como separador decimal)' },
  'number-list': { test: /^-?\d+(\.\d+)?(\s*,\s*-?\d+(\.\d+)?)*$/, hint: 'números separados por vírgula' },
  column: { test: /^[A-Za-z_][A-Za-z0-9_]*$/, hint: 'um campo existente' },
  letter: { test: /^[A-Za-z0-9]$/, hint: 'uma letra ou dígito' },
}

/** Expressão do modelo com os parâmetros; `columns` são os nomes de campo do documento. */
export function buildExpression(template: ValidationTemplate, params: Readonly<Record<string, string>>, columns: readonly string[]): BuildResult {
  let text = template.expression
  for (const param of template.params) {
    const value = (params[param.key] ?? '').trim()
    if (value === '') return { ok: false, error: `informe ${param.label}` }
    if (!PARAM_FORMS[param.type].test.test(value)) return { ok: false, error: `${param.label}: informe ${PARAM_FORMS[param.type].hint}` }
    if (param.type === 'column' && !columns.some((column) => column.toLowerCase() === value.toLowerCase())) {
      return { ok: false, error: `${param.label}: o campo não existe no documento` }
    }
    text = text.split(`{${param.key}}`).join(value)
  }
  return checkCustomExpression(text)
}

/** Combinação com nulo, só quando o usuário informou que o campo aceita nulo. */
export function wrapNullable(wrapper: string, expression: string): string {
  return wrapper.split('{expr}').join(`(${expression})`)
}

/** Expressão personalizada (modo Avançado): só conferências de forma, sem interpretar. */
export function checkCustomExpression(text: string): BuildResult {
  const value = text.trim()
  if (value === '') return { ok: false, error: 'informe a expressão' }
  if (value.length > 1000) return { ok: false, error: 'expressão longa demais' }
  if (/[\r\n\t]/.test(value)) return { ok: false, error: 'a expressão não pode ter quebra de linha nem tabulação' }
  let depth = 0
  let quote: string | null = null
  for (let i = 0; i < value.length; i++) {
    const char = value[i]
    if (char === '~') {
      i++
      continue
    }
    if (quote) {
      if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'") quote = char
    else if (char === '(') depth++
    else if (char === ')' && --depth < 0) return { ok: false, error: 'parênteses desbalanceados' }
  }
  if (quote) return { ok: false, error: 'aspas sem fechar' }
  if (depth !== 0) return { ok: false, error: 'parênteses desbalanceados' }
  return { ok: true, text: value }
}

/** Mensagem do modelo com a descrição do campo. */
export function buildMessage(template: MessageTemplate, description: string): BuildResult {
  const value = description.trim()
  if (template.text.includes('{campo}') && value === '') return { ok: false, error: 'informe a descrição do campo (TAG)' }
  return checkMessage(template.text.split('{campo}').join(value))
}

/**
 * A mensagem é gravada como expressão de texto (`'mensagem'`). Aspas e `~` são recusados, para
 * não exigir escape em dois níveis (SRD e expressão).
 */
export function checkMessage(text: string): BuildResult {
  const value = text.trim()
  if (value === '') return { ok: false, error: 'informe a mensagem' }
  if (value.length > 250) return { ok: false, error: 'mensagem longa demais' }
  if (/["'~\r\n\t]/.test(value)) return { ok: false, error: 'a mensagem não pode ter aspas, ~, quebra de linha nem tabulação' }
  return { ok: true, text: value }
}

/** `validationmsg` no SRD: a mensagem como expressão de texto entre aspas simples. */
export function encodeMessage(message: string): CodecResult {
  const checked = checkMessage(message)
  if (!checked.ok) return { ok: false, error: checked.error }
  return encodeText(`'${checked.text}'`, '""')
}

/** Mensagem legível a partir do `validationmsg` gravado como `'texto'`; senão, o texto como está. */
export function messageText(expression: string): string {
  const trimmed = expression.trim()
  return /^'[^']*'$/.test(trimmed) ? trimmed.slice(1, -1) : trimmed
}

/** Modelos que servem para o tipo de dado do campo. */
export function templatesFor<T extends { readonly kind: TemplateKind }>(templates: readonly T[], kind: TemplateKind | null): T[] {
  return templates.filter((template) => template.kind === 'any' || template.kind === kind)
}
