import { familyOfNames, type EditFamily } from '../edit/column-spec'
import type { DataField } from '../model/fields'
import type { LabElement } from '../model/types'
import { findAttr } from '../model/values'
import { FIELD_CATEGORIES, type FieldCategory, type StandardsProfile, type TemplateKind } from './profile'

/**
 * Fatos de uma Column, só com o que o SRD informa, e a classificação do campo com a origem de
 * cada informação. Nada é deduzido do nome do campo, do texto exibido nem de banco de dados.
 */

export type DataKind = 'char' | 'numeric' | 'date' | 'datetime' | 'time' | 'other'

export interface Editability {
  /** `null` = não verificável (atributo ausente ou por expressão). */
  readonly value: boolean | null
  readonly reason: string
}

export interface ColumnFacts {
  readonly element: LabElement
  readonly field: DataField | null
  /** Nome do campo em `table(...)`. */
  readonly fieldName: string | null
  readonly dataKind: DataKind | null
  /** Tamanho de `char(n)`; `null` sem tamanho no SRD. */
  readonly size: number | null
  readonly family: EditFamily | null
  readonly editable: Editability
}

const NUMERIC = new Set(['long', 'ulong', 'int', 'integer', 'decimal', 'number', 'real', 'double'])

export function dataKindOf(type: string | null): { kind: DataKind | null; size: number | null } {
  if (type === null) return { kind: null, size: null }
  // `char(20)`, `decimal(2)`, `decimal(10,2)`, `number`: tamanho só de texto.
  const match = /^\s*([a-z]+)\s*(?:\((\d+)(?:\s*,\s*\d+)?\))?\s*$/i.exec(type)
  if (!match) return { kind: 'other', size: null }
  const base = match[1].toLowerCase()
  if (base === 'char' || base === 'varchar' || base === 'string') return { kind: 'char', size: match[2] ? Number.parseInt(match[2], 10) : null }
  if (NUMERIC.has(base)) return { kind: 'numeric', size: null }
  if (base === 'date') return { kind: 'date', size: null }
  if (base === 'datetime' || base === 'timestamp') return { kind: 'datetime', size: null }
  if (base === 'time') return { kind: 'time', size: null }
  return { kind: 'other', size: null }
}

/** Valor literal sem aspas; `null` se ausente ou por expressão. */
function literal(element: LabElement, name: string): string | null {
  const attr = findAttr(element.attrs, name)
  if (!attr || attr.reading === 'expression') return null
  return attr.value.trim()
}

function present(element: LabElement, name: string): boolean {
  return findAttr(element.attrs, name) !== null
}

/**
 * Editável na execução: na ordem de tabulação (`tabsequence` entre 1 e 32765), sem `protect` ativo
 * e sem `<estilo>.displayonly=yes`. Ausente ou por expressão: não verificável.
 */
export function editabilityOf(element: LabElement, family: EditFamily | null): Editability {
  if (!present(element, 'tabsequence')) return { value: null, reason: 'tabsequence ausente no SRD' }
  const tab = literal(element, 'tabsequence')
  if (tab === null || !/^\d+$/.test(tab)) return { value: null, reason: 'tabsequence por expressão' }
  const order = Number.parseInt(tab, 10)
  if (order === 0 || order >= 32766) return { value: false, reason: 'fora da ordem de tabulação (tabsequence)' }
  if (present(element, 'protect')) {
    const protect = literal(element, 'protect')
    if (protect === null) return { value: null, reason: 'protect por expressão' }
    if (protect === '1') return { value: false, reason: 'protegida (protect=1)' }
  }
  if (family && literal(element, `${family}.displayonly`)?.toLowerCase() === 'yes') return { value: false, reason: 'somente exibição (displayonly)' }
  return { value: true, reason: 'na ordem de tabulação, sem proteção' }
}

export function factsOf(element: LabElement, field: DataField | null): ColumnFacts {
  const { kind, size } = dataKindOf(field?.type ?? null)
  const family = familyOfNames((element.attrs ?? []).map((attr) => attr.name))
  return { element, field, fieldName: field?.name ?? null, dataKind: kind, size, family, editable: editabilityOf(element, family) }
}

export type ClassificationOrigin =
  /** Informada pelo usuário para este documento. */
  | 'user'
  /** Definida no perfil para o nome do campo. */
  | 'profile'
  /** Inferida do estilo de edição atual: confirme. */
  | 'style'
  /** Determinada pelo tipo de dado (`date`, `datetime`). */
  | 'type'

export const ORIGIN_LABELS: Record<ClassificationOrigin, string> = {
  user: 'informada por você',
  profile: 'definida no perfil',
  style: 'inferida do estilo de edição atual (confirme)',
  type: 'determinada pelo tipo de dado do SRD',
}

export interface Classification {
  readonly category: FieldCategory | null
  readonly origin: ClassificationOrigin | null
  /** Categorias compatíveis com o tipo de dado, para o usuário escolher. */
  readonly candidates: readonly FieldCategory[]
  readonly reason: string
}

const BY_KIND: Record<DataKind, readonly FieldCategory[]> = {
  numeric: ['numeric-value', 'numeric-masked', 'lookup-table', 'yes-no', 'option-set', 'other'],
  char: ['string', 'string-masked', 'lookup-table', 'yes-no', 'option-set', 'other'],
  date: ['date', 'other'],
  datetime: ['datetime', 'other'],
  time: ['other'],
  other: ['other'],
}


function fromStyle(facts: FieldFacts): FieldCategory | null {
  switch (facts.family) {
    case 'dddw':
      return 'lookup-table'
    case 'checkbox':
      return 'yes-no'
    case 'radiobuttons':
    case 'ddlb':
      return 'option-set'
    case 'editmask':
      if (facts.dataKind === 'numeric') return 'numeric-masked'
      if (facts.dataKind === 'char') return 'string-masked'
      return null
    default:
      return null
  }
}

/** O que a classificação usa: tipo, estilo atual e nome do campo (só para o perfil, nunca para deduzir). */
export type FieldFacts = Pick<ColumnFacts, 'fieldName' | 'dataKind' | 'family'>

export function classify(facts: FieldFacts, chosen: FieldCategory | null | undefined, profile: StandardsProfile): Classification {
  const candidates = facts.dataKind ? BY_KIND[facts.dataKind] : FIELD_CATEGORIES
  if (chosen) return { category: chosen, origin: 'user', candidates, reason: 'classificação informada para este documento' }
  const key = facts.fieldName?.toLowerCase()
  const byProfile = key && Object.hasOwn(profile.classifications, key) ? profile.classifications[key] : undefined
  if (byProfile) return { category: byProfile, origin: 'profile', candidates, reason: 'classificação definida no perfil para este campo' }
  if (facts.dataKind === 'date') return { category: 'date', origin: 'type', candidates, reason: 'tipo date no SRD' }
  if (facts.dataKind === 'datetime') return { category: 'datetime', origin: 'type', candidates, reason: 'tipo datetime no SRD' }
  const style = fromStyle(facts)
  if (style) return { category: style, origin: 'style', candidates, reason: 'inferida do estilo de edição atual; confirme o uso do campo' }
  return {
    category: null,
    origin: null,
    candidates,
    reason: facts.dataKind
      ? 'o tipo de dado não basta para saber o uso do campo (valor, código, lista...): informe a classificação'
      : 'o campo não tem tipo legível em table(...): informe a classificação',
  }
}

/** Tipo de modelo de validação/mensagem que serve para o tipo de dado. */
export function templateKindOf(kind: DataKind | null): TemplateKind | null {
  if (kind === 'numeric') return 'numeric'
  if (kind === 'char') return 'string'
  if (kind === 'date' || kind === 'datetime') return 'datetime'
  return null
}
