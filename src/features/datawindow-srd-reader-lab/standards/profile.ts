import { EDIT_FAMILIES, encodeSpec, specAttr, type EditFamily } from '../edit/column-spec'
import { checkCustomExpression, checkMessage } from './validation'

/**
 * Perfil de padrões: os valores que o analisador usa. O motor não conhece nenhum valor de
 * organização; tudo vem daqui. Um perfil é um JSON que o usuário carrega na própria aba (nada é
 * enviado nem guardado no navegador) e pode exportar de volta.
 *
 * Valores numéricos de cor, borda e alinhamento são gravados como estão no SRD: o perfil não
 * traduz cores do sistema (perfil de referência de cores a confirmar na V-04).
 */

export type FieldCategory =
  | 'lookup-table'
  | 'yes-no'
  | 'option-set'
  | 'numeric-value'
  | 'numeric-masked'
  | 'date'
  | 'datetime'
  | 'string'
  | 'string-masked'
  | 'other'

export const FIELD_CATEGORIES: readonly FieldCategory[] = [
  'lookup-table',
  'yes-no',
  'option-set',
  'numeric-value',
  'numeric-masked',
  'date',
  'datetime',
  'string',
  'string-masked',
  'other',
]

export const CATEGORY_LABELS: Record<FieldCategory, string> = {
  'lookup-table': 'Pequena tabela de referência',
  'yes-no': 'Sim/Não ou Habilita/Desabilita',
  'option-set': 'Pequeno conjunto de opções',
  'numeric-value': 'Número de valor (quantia, quantidade)',
  'numeric-masked': 'Número com máscara (documento, identificador)',
  date: 'Data',
  datetime: 'Data e hora',
  string: 'Texto simples',
  'string-masked': 'Texto com máscara (telefone e similares)',
  other: 'Outro / sem padrão',
}

export interface CategoryRule {
  /** Estilo de edição recomendado. */
  readonly style: EditFamily
  /** Estilos que o usuário pode escolher no lugar do recomendado. */
  readonly alternatives: readonly EditFamily[]
  /**
   * Valores fixos de atributos do estilo ou das alternativas (nome completo no SRD → valor, como
   * `yes`); só os da família escolhida são usados.
   */
  readonly properties: Readonly<Record<string, string>>
  /** `<estilo>.limit` igual ao tamanho do campo (do SRD ou informado). */
  readonly limitFromSize: boolean
  /** `<estilo>.required=yes` quando o campo é NOT NULL (sempre informado pelo usuário). */
  readonly requiredFromNullability: boolean
  /** `format` deve estar preenchido (exibição; diferente de máscara de edição). */
  readonly formatRequired: boolean
  /** `editmask.mask` deve estar preenchido. */
  readonly maskRequired: boolean
  /** Sugestões oferecidas ao usuário; nunca aplicadas sem escolha. */
  readonly formatSuggestions: readonly string[]
  readonly maskSuggestions: readonly string[]
}

export type TemplateKind = 'numeric' | 'string' | 'datetime' | 'any'
export type ParamType = 'number' | 'number-list' | 'column' | 'letter'

export interface TemplateParam {
  readonly key: string
  readonly label: string
  readonly type: ParamType
}

export interface ValidationTemplate {
  readonly id: string
  /** Em linguagem comum, para o modo Simples. */
  readonly label: string
  readonly kind: TemplateKind
  /** Texto da expressão com `{chave}` para cada parâmetro. Nunca avaliada. */
  readonly expression: string
  readonly params: readonly TemplateParam[]
}

export interface MessageTemplate {
  readonly id: string
  readonly label: string
  readonly kind: TemplateKind
  /** Texto com `{campo}` para a descrição do campo. */
  readonly text: string
}

export interface StandardsProfile {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly general: {
    readonly dataWindowColor: number | null
    readonly columnColorEditable: number | null
    readonly columnColorReadOnly: number | null
    readonly columnBorder: number | null
    readonly textBorderFreeform: number | null
    readonly textBorderTabular: number | null
    readonly alignmentNumeric: number | null
    readonly alignmentOther: number | null
    readonly tagRequired: boolean
    /** Complemento do TAG para consulta F2, com `{descricao}`; `null` = sem complemento. */
    readonly f2Suffix: string | null
  }
  readonly categories: Readonly<Partial<Record<FieldCategory, CategoryRule>>>
  readonly validation: {
    readonly requireForEditable: boolean
    readonly requireForRequired: boolean
    readonly templates: readonly ValidationTemplate[]
    /** Combinação com nulo, com `{expr}`; usada só quando o usuário diz que o campo aceita nulo. */
    readonly nullableWrapper: string | null
    readonly messageForRequired: boolean
    readonly messageForDates: boolean
    readonly messageTemplates: readonly MessageTemplate[]
  }
  readonly initial: {
    /** Recomendar `initial` zero para números de valor, quando vazio. */
    readonly zeroForNumericValues: boolean
  }
  /** Classificação de campos por nome (definida no perfil, não inferida). Chave em minúsculas. */
  readonly classifications: Readonly<Record<string, FieldCategory>>
}

export type ProfileResult = { readonly ok: true; readonly profile: StandardsProfile } | { readonly ok: false; readonly error: string }

/** Marca do formato, para recusar JSON de outra origem. */
export const PROFILE_FORMAT = 'energisetools.datawindow-standards'
export const PROFILE_VERSION = 1
/** Teto de tamanho do arquivo de perfil: lido inteiro na memória da aba. */
export const MAX_PROFILE_BYTES = 256 * 1024

class ProfileError extends Error {}

type Json = unknown

function obj(value: Json, where: string): Record<string, Json> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new ProfileError(`${where}: esperado um objeto`)
  return value as Record<string, Json>
}

/** Texto de uma linha: caracteres de controle (inclusive tabulação e quebra de linha) são recusados. */
function str(value: Json, where: string, max = 200): string {
  if (typeof value !== 'string') throw new ProfileError(`${where}: esperado texto`)
  if (value.length > max) throw new ProfileError(`${where}: texto longo demais`)
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) throw new ProfileError(`${where}: caractere de controle ou quebra de linha`)
  }
  return value
}

/** Recusa chaves fora das conhecidas: um erro de digitação no perfil não pode passar em silêncio. */
function known(input: Record<string, Json>, keys: readonly string[], where: string): Record<string, Json> {
  const unknown = Object.keys(input).filter((key) => !keys.includes(key))
  if (unknown.length > 0) throw new ProfileError(`${where}: chave desconhecida (${unknown.slice(0, 3).join(', ')})`)
  return input
}

function optStr(value: Json, where: string, max = 200): string | null {
  return value === undefined || value === null ? null : str(value, where, max)
}

function bool(value: Json, where: string, fallback: boolean): boolean {
  if (value === undefined) return fallback
  if (typeof value !== 'boolean') throw new ProfileError(`${where}: esperado true ou false`)
  return value
}

function code(value: Json, where: string): number | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 0x7fffffff) throw new ProfileError(`${where}: esperado inteiro não negativo`)
  return value
}

function list<T>(value: Json, where: string, item: (entry: Json, at: string) => T, max = 50): T[] {
  if (value === undefined) return []
  if (!Array.isArray(value)) throw new ProfileError(`${where}: esperada uma lista`)
  if (value.length > max) throw new ProfileError(`${where}: itens demais`)
  return value.map((entry, index) => item(entry, `${where}[${index}]`))
}

function family(value: Json, where: string): EditFamily {
  const text = str(value, where)
  if (!(EDIT_FAMILIES as readonly string[]).includes(text)) throw new ProfileError(`${where}: estilo desconhecido`)
  return text as EditFamily
}

const ID = /^[a-z0-9][a-z0-9-]{0,62}$/
const KINDS: readonly TemplateKind[] = ['numeric', 'string', 'datetime', 'any']
const PARAM_TYPES: readonly ParamType[] = ['number', 'number-list', 'column', 'letter']

function categoryRule(value: Json, where: string): CategoryRule {
  const input = known(obj(value, where), ['style', 'alternatives', 'properties', 'limitFromSize', 'requiredFromNullability', 'formatRequired', 'maskRequired', 'formatSuggestions', 'maskSuggestions'], where)
  const style = family(input.style, `${where}.style`)
  const alternatives = list(input.alternatives, `${where}.alternatives`, family, 6)
  const families = new Set<EditFamily>([style, ...alternatives])
  const properties: Record<string, string> = {}
  for (const [name, raw] of Object.entries(obj(input.properties ?? {}, `${where}.properties`))) {
    const attr = specAttr(name)
    if (!attr || !attr.family || !families.has(attr.family)) throw new ProfileError(`${where}.properties: ${name} não é atributo do estilo ${style} nem das alternativas`)
    if (/\.(limit|required|mask|on|off|name|displaycolumn|datacolumn)$/.test(attr.name)) {
      throw new ProfileError(`${where}.properties: ${name} depende do campo e não pode ter valor fixo no perfil`)
    }
    const text = str(raw, `${where}.properties.${name}`)
    if (!encodeSpec(attr.kind, attr.name, text).ok) throw new ProfileError(`${where}.properties.${name}: valor inválido`)
    properties[attr.name] = text
  }
  return {
    style,
    alternatives,
    properties,
    limitFromSize: bool(input.limitFromSize, `${where}.limitFromSize`, false),
    requiredFromNullability: bool(input.requiredFromNullability, `${where}.requiredFromNullability`, false),
    formatRequired: bool(input.formatRequired, `${where}.formatRequired`, false),
    maskRequired: bool(input.maskRequired, `${where}.maskRequired`, false),
    formatSuggestions: list(input.formatSuggestions, `${where}.formatSuggestions`, (entry, at) => str(entry, at, 80), 20),
    maskSuggestions: list(input.maskSuggestions, `${where}.maskSuggestions`, (entry, at) => str(entry, at, 80), 20),
  }
}

function placeholders(text: string): string[] {
  return [...text.matchAll(/\{([a-z][a-z0-9_]*)\}/g)].map((match) => match[1])
}

function validationTemplate(value: Json, where: string): ValidationTemplate {
  const input = known(obj(value, where), ['id', 'label', 'kind', 'expression', 'params'], where)
  const id = str(input.id, `${where}.id`, 63)
  if (!ID.test(id)) throw new ProfileError(`${where}.id: use letras minúsculas, números e hífen`)
  const kind = str(input.kind, `${where}.kind`) as TemplateKind
  if (!KINDS.includes(kind)) throw new ProfileError(`${where}.kind: tipo desconhecido`)
  const expression = str(input.expression, `${where}.expression`, 500)
  const params = list(input.params, `${where}.params`, (entry, at) => {
    const param = known(obj(entry, at), ['key', 'label', 'type'], at)
    const key = str(param.key, `${at}.key`, 30)
    if (!/^[a-z][a-z0-9_]*$/.test(key)) throw new ProfileError(`${at}.key: nome inválido`)
    const type = str(param.type, `${at}.type`) as ParamType
    if (!PARAM_TYPES.includes(type)) throw new ProfileError(`${at}.type: tipo desconhecido`)
    return { key, label: str(param.label, `${at}.label`, 80), type }
  }, 5)
  if (!checkCustomExpression(expression.replace(/\{[a-z][a-z0-9_]*\}/g, '0')).ok) throw new ProfileError(`${where}.expression: parênteses ou aspas desbalanceados`)
  const declared = new Set(params.map((param) => param.key))
  for (const used of placeholders(expression)) {
    if (!declared.has(used)) throw new ProfileError(`${where}.expression: {${used}} sem parâmetro declarado`)
  }
  return { id, label: str(input.label, `${where}.label`, 120), kind, expression, params }
}

function messageTemplate(value: Json, where: string): MessageTemplate {
  const input = known(obj(value, where), ['id', 'label', 'kind', 'text'], where)
  const id = str(input.id, `${where}.id`, 63)
  if (!ID.test(id)) throw new ProfileError(`${where}.id: use letras minúsculas, números e hífen`)
  const kind = str(input.kind, `${where}.kind`) as TemplateKind
  if (!KINDS.includes(kind)) throw new ProfileError(`${where}.kind: tipo desconhecido`)
  const text = str(input.text, `${where}.text`, 200)
  if (placeholders(text).some((key) => key !== 'campo')) throw new ProfileError(`${where}.text: só {campo} é aceito`)
  if (!checkMessage(text.split('{campo}').join('x')).ok) throw new ProfileError(`${where}.text: sem aspas, ~ nem quebra de linha`)
  return { id, label: str(input.label, `${where}.label`, 120), kind, text }
}

/** Confere e normaliza um perfil (objeto já lido do JSON). Nada é aceito pela metade. */
export function readProfile(value: Json): ProfileResult {
  try {
    const raw = obj(value, 'perfil')
    if (raw.format !== PROFILE_FORMAT) throw new ProfileError(`perfil: campo "format" deve ser "${PROFILE_FORMAT}"`)
    if (raw.version !== PROFILE_VERSION) throw new ProfileError(`perfil: versão não suportada (esperada ${PROFILE_VERSION})`)
    const input = known(raw, ['format', 'version', 'id', 'name', 'description', 'general', 'categories', 'validation', 'initial', 'classifications'], 'perfil')
    const id = str(input.id, 'perfil.id', 63)
    if (!ID.test(id)) throw new ProfileError('perfil.id: use letras minúsculas, números e hífen')
    const general = known(
      obj(input.general ?? {}, 'perfil.general'),
      ['dataWindowColor', 'columnColorEditable', 'columnColorReadOnly', 'columnBorder', 'textBorderFreeform', 'textBorderTabular', 'alignmentNumeric', 'alignmentOther', 'tagRequired', 'f2Suffix'],
      'perfil.general',
    )
    const categoriesInput = obj(input.categories ?? {}, 'perfil.categories')
    const categories: Partial<Record<FieldCategory, CategoryRule>> = {}
    for (const [name, rule] of Object.entries(categoriesInput)) {
      if (!(FIELD_CATEGORIES as readonly string[]).includes(name)) throw new ProfileError(`perfil.categories: categoria ${name} desconhecida`)
      categories[name as FieldCategory] = categoryRule(rule, `perfil.categories.${name}`)
    }
    const validation = known(
      obj(input.validation ?? {}, 'perfil.validation'),
      ['requireForEditable', 'requireForRequired', 'templates', 'nullableWrapper', 'messageForRequired', 'messageForDates', 'messageTemplates'],
      'perfil.validation',
    )
    const nullableWrapper = optStr(validation.nullableWrapper, 'perfil.validation.nullableWrapper', 200)
    if (nullableWrapper !== null && !nullableWrapper.includes('{expr}')) throw new ProfileError('perfil.validation.nullableWrapper: precisa de {expr}')
    const initial = known(obj(input.initial ?? {}, 'perfil.initial'), ['zeroForNumericValues'], 'perfil.initial')
    const classifications: Record<string, FieldCategory> = {}
    for (const [name, category] of Object.entries(obj(input.classifications ?? {}, 'perfil.classifications'))) {
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) throw new ProfileError(`perfil.classifications: nome de campo inválido`)
      const text = str(category, `perfil.classifications.${name}`)
      if (!(FIELD_CATEGORIES as readonly string[]).includes(text)) throw new ProfileError(`perfil.classifications.${name}: categoria desconhecida`)
      classifications[name.toLowerCase()] = text as FieldCategory
    }
    const f2Suffix = optStr(general.f2Suffix, 'perfil.general.f2Suffix', 120)
    if (f2Suffix !== null && f2Suffix.split('{descricao}').length !== 2) throw new ProfileError('perfil.general.f2Suffix: precisa de exatamente um {descricao}')
    const profile: StandardsProfile = {
      id,
      name: str(input.name, 'perfil.name', 80),
      description: optStr(input.description, 'perfil.description', 500) ?? '',
      general: {
        dataWindowColor: code(general.dataWindowColor, 'perfil.general.dataWindowColor'),
        columnColorEditable: code(general.columnColorEditable, 'perfil.general.columnColorEditable'),
        columnColorReadOnly: code(general.columnColorReadOnly, 'perfil.general.columnColorReadOnly'),
        columnBorder: code(general.columnBorder, 'perfil.general.columnBorder'),
        textBorderFreeform: code(general.textBorderFreeform, 'perfil.general.textBorderFreeform'),
        textBorderTabular: code(general.textBorderTabular, 'perfil.general.textBorderTabular'),
        alignmentNumeric: code(general.alignmentNumeric, 'perfil.general.alignmentNumeric'),
        alignmentOther: code(general.alignmentOther, 'perfil.general.alignmentOther'),
        tagRequired: bool(general.tagRequired, 'perfil.general.tagRequired', false),
        f2Suffix,
      },
      categories,
      validation: {
        requireForEditable: bool(validation.requireForEditable, 'perfil.validation.requireForEditable', false),
        requireForRequired: bool(validation.requireForRequired, 'perfil.validation.requireForRequired', false),
        templates: list(validation.templates, 'perfil.validation.templates', validationTemplate),
        nullableWrapper,
        messageForRequired: bool(validation.messageForRequired, 'perfil.validation.messageForRequired', false),
        messageForDates: bool(validation.messageForDates, 'perfil.validation.messageForDates', false),
        messageTemplates: list(validation.messageTemplates, 'perfil.validation.messageTemplates', messageTemplate),
      },
      initial: { zeroForNumericValues: bool(initial.zeroForNumericValues, 'perfil.initial.zeroForNumericValues', false) },
      classifications,
    }
    const ids = profile.validation.templates.map((template) => template.id)
    if (new Set(ids).size !== ids.length) throw new ProfileError('perfil.validation.templates: id repetido')
    return { ok: true, profile }
  } catch (error) {
    return { ok: false, error: error instanceof ProfileError ? error.message : 'perfil inválido' }
  }
}

/**
 * Texto do arquivo → perfil. A mensagem de erro aponta o caminho do campo e, no máximo, nomes de
 * chaves ou atributos do próprio perfil; nunca repete valores nem trechos do arquivo.
 */
export function parseProfileText(text: string): ProfileResult {
  if (text.length > MAX_PROFILE_BYTES) return { ok: false, error: 'arquivo de perfil grande demais' }
  let value: unknown
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    return { ok: false, error: 'o arquivo não é um JSON válido' }
  }
  return readProfile(value)
}

/** Perfil → JSON para exportar (mesmo formato aceito na importação). */
export function profileToJson(profile: StandardsProfile): string {
  return `${JSON.stringify({ format: PROFILE_FORMAT, version: PROFILE_VERSION, ...profile }, null, 2)}\n`
}

/**
 * Perfil de demonstração, **fictício**: mostra o mecanismo sem representar as regras de nenhuma
 * organização. Só convenções genéricas, sem cores, bordas nem modelos de mensagem próprios.
 */
const DEMO_INPUT = {
  format: PROFILE_FORMAT,
  version: PROFILE_VERSION,
  id: 'demonstracao',
  name: 'Perfil de demonstração (fictício)',
  description: 'Exemplo genérico para conhecer o mecanismo. Carregue o perfil da sua equipe (JSON) para analisar com as regras reais.',
  general: {},
  categories: {
    'numeric-value': { style: 'edit', properties: {}, formatRequired: true, requiredFromNullability: true, formatSuggestions: ['#,##0.00'] },
    string: { style: 'edit', properties: {}, limitFromSize: true, requiredFromNullability: true },
    date: { style: 'editmask', properties: {}, maskRequired: true, requiredFromNullability: true },
    datetime: { style: 'editmask', properties: {}, maskRequired: true, requiredFromNullability: true },
  },
  validation: {
    requireForRequired: true,
    templates: [{ id: 'com-conteudo', label: 'Com conteúdo', kind: 'string', expression: 'len(gettext()) > 0', params: [] }],
    messageForRequired: true,
    messageTemplates: [{ id: 'campo-obrigatorio', label: 'Campo obrigatório', kind: 'any', text: '{campo} deve ser informado' }],
  },
}

const demo = readProfile(DEMO_INPUT)
if (!demo.ok) throw new Error(demo.error)
export const DEMO_PROFILE: StandardsProfile = demo.profile
