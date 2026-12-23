import type { SrdTree } from '@/features/datawindow-editor/syntax'
import { encodeInteger, encodeText } from '../edit/codecs'
import {
  decodeSpec,
  encodeSpec,
  FAMILY_LABELS,
  FAMILY_REQUIRED,
  familyConflict,
  familyProblem,
  specAttr,
  type EditFamily,
  type SpecValue,
  type TableSpecAttr,
} from '../edit/column-spec'
import { isInsertable } from '../edit/properties'
import { dataFields, type DataField } from '../model/fields'
import type { LabDocument, LabElement } from '../model/types'
import { findAttr } from '../model/values'
import { resolveColorNumber } from '../rendering/colors'
import { classify, factsOf, templateKindOf, type Classification, type ColumnFacts } from './classify'
import { CATEGORY_LABELS, type CategoryRule, type FieldCategory, type StandardsProfile } from './profile'
import { buildExpression, buildMessage, checkCustomExpression, checkMessage, encodeMessage, messageText, templatesFor, wrapNullable } from './validation'

/**
 * Analisador de conformidade: percorre as Columns (e os Texts e o DataWindow, nas regras gerais),
 * aplica as regras do perfil e devolve uma constatação por regra. Só lê: nada é alterado aqui. Cada
 * constatação divergente com informação suficiente traz a alteração planejada (`change`), que o
 * aplicador (`apply.ts`) transforma numa operação do editor.
 */

export type FindingStatus = 'conforme' | 'divergente' | 'requer-informacao' | 'nao-verificavel' | 'nao-aplicavel'

export const STATUS_LABELS: Record<FindingStatus, string> = {
  conforme: 'Conforme',
  divergente: 'Divergente',
  'requer-informacao': 'Requer informação',
  'nao-verificavel': 'Não verificável',
  'nao-aplicavel': 'Não aplicável',
}

export type InfoNeed =
  | 'category'
  | 'nullability'
  | 'size'
  | 'format'
  | 'mask'
  | 'validation'
  | 'message'
  | 'tag'
  | 'checkbox'
  | 'initial'
  | 'dddw'
  | 'radio-columns'
  | 'presentation'

export type PlannedChange =
  | { readonly kind: 'control'; readonly itemKey: string; readonly name: string; readonly raw: string }
  | { readonly kind: 'table'; readonly fieldIndex: number; readonly name: TableSpecAttr; readonly raw: string }
  | { readonly kind: 'style'; readonly itemKey: string; readonly family: EditFamily; readonly values: readonly SpecValue[] }

export interface Finding {
  /** Estável para a mesma árvore: `<elemento>|<regra>`. */
  readonly id: string
  readonly ruleId: string
  readonly ruleLabel: string
  readonly subjectId: string
  readonly subjectLabel: string
  /** Atributo(s) do SRD (modo Avançado). */
  readonly property: string
  /** Nome em linguagem comum (modo Simples). */
  readonly propertyLabel: string
  readonly status: FindingStatus
  /** Valor atual legível; `null` = ausente. */
  readonly current: string | null
  readonly currentRaw: string | null
  readonly recommended: string | null
  readonly recommendedRaw: string | null
  readonly reason: string
  readonly change: PlannedChange | null
  /** Divergente, mas a alteração não é segura: o motivo. */
  readonly blocked: string | null
  readonly needs: readonly InfoNeed[]
}

export type ValidationChoice =
  | { readonly templateId: string; readonly params: Readonly<Record<string, string>> }
  | { readonly custom: string }

/** Informações dadas pelo usuário para um campo, só para o documento aberto (memória da aba). */
export interface FieldDecision {
  readonly category?: FieldCategory
  readonly style?: EditFamily
  readonly nullable?: 'null' | 'not-null'
  readonly size?: number
  readonly format?: string
  readonly mask?: string
  readonly validation?: ValidationChoice
  /** O campo aceita nulo e a validação deve aceitá-lo (`nullableWrapper` do perfil). */
  readonly allowNull?: boolean
  readonly message?: string
  readonly messageTemplateId?: string
  readonly tag?: string
  /** Descrição da consulta F2; só com configuração explícita. */
  readonly f2?: string
  readonly initial?: string
  readonly checkbox?: { readonly on: string; readonly off: string }
  readonly dddw?: { readonly name: string; readonly displayColumn: string; readonly dataColumn: string; readonly percentWidth?: number }
  readonly radioColumns?: number
  readonly alignmentException?: boolean
  readonly preserveCase?: boolean
}

export interface Decisions {
  readonly presentation?: 'freeform' | 'tabular'
  /** Chave: nome do campo em minúsculas. */
  readonly fields: Readonly<Record<string, FieldDecision>>
}

export const NO_DECISIONS: Decisions = { fields: {} }

export interface ColumnReport {
  readonly element: LabElement
  readonly facts: ColumnFacts
  readonly classification: Classification
  /** Estilo que o perfil recomenda para a classificação (com a escolha do usuário). */
  readonly targetFamily: EditFamily | null
  readonly rule: CategoryRule | null
  readonly decision: FieldDecision
  readonly findings: readonly Finding[]
  readonly status: FindingStatus
}

export interface StandardsSummary {
  readonly columns: number
  readonly conformes: number
  readonly divergentes: number
  readonly requerInformacao: number
  readonly naoVerificaveis: number
  /** Constatações de regras que não se aplicam. */
  readonly regrasNaoAplicaveis: number
  /** Divergências com alteração segura pronta. */
  readonly seguras: number
}

export interface StandardsReport {
  readonly columns: readonly ColumnReport[]
  /** DataWindow e Texts. */
  readonly general: readonly Finding[]
  readonly summary: StandardsSummary
  /** Estilo de apresentação usado na regra de borda dos Texts. */
  readonly presentation: 'freeform' | 'tabular' | 'grid' | null
}

export interface AnalysisInput {
  readonly document: LabDocument
  readonly tree: SrdTree
  readonly profile: StandardsProfile
  readonly decisions: Decisions
  /** Só esta Column (nome do controle), para "Aplicar padrão à Column". */
  readonly onlyColumn?: string | null
}

// ── Rótulos de códigos (DataWindow Reference: Border, Alignment) ─────────────

const BORDER_LABELS: Record<number, string> = { 0: 'sem borda', 1: 'sombra', 2: 'caixa', 3: 'redimensionável', 4: 'sublinhado', 5: '3D Lowered', 6: '3D Raised' }
const ALIGNMENT_LABELS: Record<number, string> = { 0: 'esquerda', 1: 'direita', 2: 'centro', 3: 'justificado' }

function codeLabel(name: string, value: number): string {
  if (name === 'border') return `${value} (${BORDER_LABELS[value] ?? 'código do SRD'})`
  if (name === 'alignment') return `${value} (${ALIGNMENT_LABELS[value] ?? 'código do SRD'})`
  if (name.endsWith('color')) {
    const color = resolveColorNumber(value)
    return color.label ? `${value} (${color.label})` : String(value)
  }
  return String(value)
}

function shown(raw: string | null, kind: 'text' | 'raw' = 'raw'): string | null {
  if (raw === null) return null
  if (kind === 'text' && raw.startsWith('"') && raw.endsWith('"')) return raw.slice(1, -1)
  return raw
}

// ── Construção das constatações ─────────────────────────────────────────────

interface Subject {
  readonly id: string
  readonly label: string
  readonly element: LabElement
}

interface FindingInput {
  readonly ruleId: string
  readonly ruleLabel: string
  readonly property: string
  readonly propertyLabel: string
  readonly status: FindingStatus
  readonly current?: string | null
  readonly currentRaw?: string | null
  readonly recommended?: string | null
  readonly recommendedRaw?: string | null
  readonly reason: string
  readonly change?: PlannedChange | null
  readonly blocked?: string | null
  readonly needs?: readonly InfoNeed[]
}

function finding(subject: Subject, input: FindingInput): Finding {
  return {
    id: `${subject.id}|${input.ruleId}`,
    subjectId: subject.id,
    subjectLabel: subject.label,
    current: null,
    currentRaw: null,
    recommended: null,
    recommendedRaw: null,
    change: null,
    blocked: null,
    needs: [],
    ...input,
  }
}

function attrNames(element: LabElement): string[] {
  return (element.attrs ?? []).map((attr) => attr.name)
}

/** Pode gravar `name` no controle? Motivo quando não pode. */
function controlWriteProblem(element: LabElement, name: string): string | null {
  const attr = findAttr(element.attrs, name)
  if (attr) return attr.reading === 'expression' ? 'valor atual por expressão: não é sobrescrito' : null
  if (!isInsertable(element.keyword, name)) return `${name} ausente e não pode ser incluído em ${element.keyword}`
  return familyConflict(attrNames(element), name)
}

/** Constatação de um código inteiro do controle (cor, borda, alinhamento). */
function codeFinding(subject: Subject, ruleId: string, ruleLabel: string, name: string, propertyLabel: string, expected: number, reason: string): Finding {
  const attr = findAttr(subject.element.attrs, name)
  const base = { ruleId, ruleLabel, property: name, propertyLabel, recommended: codeLabel(name, expected), currentRaw: attr?.raw ?? null }
  if (attr && attr.reading === 'expression') {
    return finding(subject, { ...base, status: 'nao-verificavel', current: attr.raw, reason: 'valor definido por expressão: não é avaliado nem sobrescrito' })
  }
  const current = attr && /^-?\d+$/.test(attr.value) ? Number.parseInt(attr.value, 10) : null
  if (attr && current === null) return finding(subject, { ...base, status: 'nao-verificavel', current: attr.raw, reason: 'valor não numérico no SRD' })
  if (current === expected) return finding(subject, { ...base, status: 'conforme', current: codeLabel(name, current), reason })
  const problem = controlWriteProblem(subject.element, name)
  const encoded = encodeInteger(String(expected), attr?.raw ?? '""')
  const raw = encoded.ok ? encoded.raw : null
  return finding(subject, {
    ...base,
    status: 'divergente',
    current: current === null ? null : codeLabel(name, current),
    recommendedRaw: raw,
    reason,
    blocked: problem ?? (raw ? null : 'valor recusado'),
    change: problem || !raw ? null : { kind: 'control', itemKey: subject.element.id, name, raw },
  })
}

/** Constatação de um atributo de estilo de edição (`edit.autoselect=yes`...). */
function specFinding(subject: Subject, ruleId: string, name: string, value: string, reason: string): Finding {
  const spec = specAttr(name)!
  const attr = findAttr(subject.element.attrs, name)
  const base = { ruleId, ruleLabel: spec.label, property: name, propertyLabel: spec.label, recommended: value, currentRaw: attr?.raw ?? null }
  const current = attr ? decodeSpec(spec.kind, attr.raw) : null
  if (attr && current === null) return finding(subject, { ...base, status: 'nao-verificavel', current: attr.raw, reason: 'valor definido por expressão: não é sobrescrito' })
  const wanted = spec.kind === 'yesno' || spec.kind === 'case' ? value.toLowerCase() : value
  if (current === wanted) return finding(subject, { ...base, status: 'conforme', current, reason })
  const encoded = encodeSpec(spec.kind, spec.name, value)
  const problem = controlWriteProblem(subject.element, name) ?? (encoded.ok ? null : encoded.error)
  return finding(subject, {
    ...base,
    status: 'divergente',
    current,
    recommendedRaw: encoded.ok ? encoded.raw : null,
    reason,
    blocked: problem,
    change: problem || !encoded.ok ? null : { kind: 'control', itemKey: subject.element.id, name: spec.name, raw: encoded.raw },
  })
}

function needInfo(subject: Subject, input: Omit<FindingInput, 'status'> & { needs: readonly InfoNeed[] }): Finding {
  return finding(subject, { ...input, status: 'requer-informacao' })
}

function tableRaw(field: DataField | null, name: TableSpecAttr): string | null {
  return field?.attrs ? (findAttr(field.attrs, name)?.raw ?? null) : null
}

/** Texto decodificado do valor de `table(...)` (escapes do SRD resolvidos), vazio = ausente. */
function tableValue(field: DataField | null, name: TableSpecAttr): string {
  const attr = field?.attrs ? findAttr(field.attrs, name) : null
  return attr ? attr.value.trim() : ''
}

// ── Column ───────────────────────────────────────────────────────────────────

/** Valor próprio do objeto (nunca do protótipo: um campo chamado `constructor` não vira função). */
export function own<T>(record: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined
}

/**
 * Chave das informações do usuário: o nome do campo (Columns repetidas compartilham); Column sem
 * campo em `table(...)`, `@<nome do controle>`.
 */
export function decisionKey(fieldName: string | null, controlName: string | null): string {
  if (fieldName) return fieldName.toLowerCase()
  return controlName ? `@${controlName.toLowerCase()}` : ''
}

const LIMIT_FAMILIES: readonly EditFamily[] = ['edit', 'ddlb', 'dddw']
const REQUIRED_FAMILIES: readonly EditFamily[] = ['edit', 'editmask', 'ddlb', 'dddw']

function isGeneral(format: string | null): boolean {
  return format === null || format.trim() === '' || format.trim().toLowerCase() === '[general]'
}

/** Valores derivados do campo para o estilo: o que se sabe, sem inventar. */
function derivedValues(facts: ColumnFacts, rule: CategoryRule, family: EditFamily, decision: FieldDecision): { values: Map<string, string>; needs: InfoNeed[] } {
  const values = new Map<string, string>()
  const needs: InfoNeed[] = []
  for (const [name, value] of Object.entries(rule.properties)) {
    if (specAttr(name)?.family !== family) continue
    if (name.endsWith('.case') && decision.preserveCase) continue
    values.set(name, value)
  }
  if (rule.limitFromSize && LIMIT_FAMILIES.includes(family)) {
    const size = decision.size ?? facts.size
    if (size !== null && size !== undefined) values.set(`${family}.limit`, String(size))
    else needs.push('size')
  }
  if (rule.requiredFromNullability && REQUIRED_FAMILIES.includes(family)) {
    if (decision.nullable) values.set(`${family}.required`, decision.nullable === 'not-null' ? 'yes' : 'no')
    else needs.push('nullability')
  }
  if (family === 'editmask') {
    const mask = currentLiteral(facts.element, 'editmask.mask') || decision.mask
    if (mask) values.set('editmask.mask', mask)
    else needs.push('mask')
  }
  if (family === 'checkbox') {
    const on = currentLiteral(facts.element, 'checkbox.on') || decision.checkbox?.on
    const off = currentLiteral(facts.element, 'checkbox.off') || decision.checkbox?.off
    if (on && off) {
      values.set('checkbox.on', on)
      values.set('checkbox.off', off)
    } else needs.push('checkbox')
  }
  if (family === 'dddw') {
    const config = decision.dddw
    const name = currentLiteral(facts.element, 'dddw.name') || config?.name
    const display = currentLiteral(facts.element, 'dddw.displaycolumn') || config?.displayColumn
    const data = currentLiteral(facts.element, 'dddw.datacolumn') || config?.dataColumn
    if (name && display && data) {
      values.set('dddw.name', name)
      values.set('dddw.displaycolumn', display)
      values.set('dddw.datacolumn', data)
      if (config?.percentWidth !== undefined) values.set('dddw.percentwidth', String(config.percentWidth))
    } else needs.push('dddw')
  }
  if (family === 'radiobuttons') {
    const columns = decision.radioColumns ?? rule.properties['radiobuttons.columns']
    if (columns !== undefined) values.set('radiobuttons.columns', String(columns))
    else needs.push('radio-columns')
  }
  return { values, needs }
}

/** Valor literal decodificado do controle; vazio quando ausente ou por expressão. */
function currentLiteral(element: LabElement, name: string): string {
  const attr = findAttr(element.attrs, name)
  if (!attr || attr.reading === 'expression') return ''
  return attr.value
}

function analyzeColumn(element: LabElement, field: DataField | null, input: AnalysisInput, fieldNames: readonly string[]): ColumnReport {
  const { profile } = input
  const facts = factsOf(element, field)
  const key = decisionKey(facts.fieldName, element.name)
  const decision: FieldDecision = (key && own(input.decisions.fields, key)) || {}
  const classification = classify(facts, decision.category, profile)
  const rule = classification.category ? (profile.categories[classification.category] ?? null) : null
  const targetFamily = rule ? (decision.style && (decision.style === rule.style || rule.alternatives.includes(decision.style)) ? decision.style : rule.style) : null
  const subject: Subject = { id: element.id, label: element.name ?? facts.fieldName ?? element.id, element }
  const findings: Finding[] = []
  const g = profile.general

  // Regras gerais (5.2, 5.3, 17.2, 17.1)
  if (g.columnColorEditable !== null || g.columnColorReadOnly !== null) {
    const label = 'Cor de fundo da Column'
    if (facts.editable.value === null) {
      findings.push(finding(subject, { ruleId: 'column-background', ruleLabel: label, property: 'background.color', propertyLabel: 'Cor de fundo', status: 'nao-verificavel', currentRaw: findAttr(element.attrs, 'background.color')?.raw ?? null, current: shown(findAttr(element.attrs, 'background.color')?.raw ?? null), reason: `editabilidade não verificável: ${facts.editable.reason}` }))
    } else {
      const expected = facts.editable.value ? g.columnColorEditable : g.columnColorReadOnly
      if (expected === null) {
        findings.push(finding(subject, { ruleId: 'column-background', ruleLabel: label, property: 'background.color', propertyLabel: 'Cor de fundo', status: 'nao-aplicavel', reason: 'o perfil não define a cor para este caso' }))
      } else {
        const reason = `${facts.editable.value ? 'Column editável' : 'Column não editável'} (${facts.editable.reason}); só aparece com fundo opaco (background.mode)`
        findings.push(codeFinding(subject, 'column-background', label, 'background.color', 'Cor de fundo', expected, reason))
      }
    }
  }
  if (g.columnBorder !== null) findings.push(codeFinding(subject, 'column-border', 'Borda da Column', 'border', 'Borda', g.columnBorder, 'borda padrão das Columns'))
  if (g.alignmentNumeric !== null || g.alignmentOther !== null) {
    const base = { ruleId: 'column-alignment', ruleLabel: 'Alinhamento', property: 'alignment', propertyLabel: 'Alinhamento' }
    if (decision.alignmentException) findings.push(finding(subject, { ...base, status: 'nao-aplicavel', reason: 'exceção informada para este campo' }))
    else if (facts.dataKind === null) findings.push(finding(subject, { ...base, status: 'nao-verificavel', reason: 'o campo não tem tipo legível em table(...)' }))
    else {
      const numeric = facts.dataKind === 'numeric'
      const expected = numeric ? g.alignmentNumeric : g.alignmentOther
      if (expected === null) findings.push(finding(subject, { ...base, status: 'nao-aplicavel', reason: 'o perfil não define o alinhamento para este tipo' }))
      else findings.push(codeFinding(subject, base.ruleId, base.ruleLabel, 'alignment', 'Alinhamento', expected, `${numeric ? 'tipo numérico' : 'tipo não numérico'} (${field?.type ?? '?'})`))
    }
  }
  if (g.tagRequired) findings.push(tagFinding(subject, decision, profile))

  // Estilo de edição e propriedades (seções 7 a 15)
  const styleBase = { ruleId: 'column-style', ruleLabel: 'Estilo de edição', property: 'edit style', propertyLabel: 'Estilo de edição', current: facts.family ? FAMILY_LABELS[facts.family] : null }
  if (!classification.category) {
    findings.push(needInfo(subject, { ...styleBase, reason: classification.reason, needs: ['category'] }))
  } else if (!rule || !targetFamily) {
    findings.push(finding(subject, { ...styleBase, status: 'nao-aplicavel', reason: `o perfil não define padrão para "${CATEGORY_LABELS[classification.category]}"` }))
  } else if (facts.family === targetFamily) {
    findings.push(finding(subject, { ...styleBase, status: 'conforme', recommended: FAMILY_LABELS[targetFamily], reason: `padrão para ${CATEGORY_LABELS[classification.category]}` }))
    findings.push(...familyFindings(subject, facts, rule, targetFamily, decision))
  } else {
    findings.push(styleFinding(subject, facts, rule, targetFamily, decision, classification.category, styleBase))
  }
  if (rule && rule.formatRequired) findings.push(formatFinding(subject, decision))

  // Column Specification (seção 16)
  if (field) {
    const required = decision.nullable === 'not-null'
    findings.push(initialFinding(subject, facts, field, classification.category, decision, profile))
    findings.push(validationFinding(subject, facts, field, decision, profile, required, fieldNames))
    findings.push(messageFinding(subject, facts, field, decision, profile, required))
  }

  return { element, facts, classification, targetFamily, rule, decision, findings, status: worst(findings) }
}

/**
 * Descrição do TAG sem o complemento F2 do perfil (só quando o TAG termina exatamente com a forma do
 * complemento). Sem complemento reconhecido, o TAG inteiro.
 */
export function tagDescription(tag: string, profile: StandardsProfile): string {
  const value = tag.trim()
  const template = profile.general.f2Suffix
  if (!template) return value
  const [before, after = ''] = template.split('{descricao}')
  const start = before ? tag.lastIndexOf(before) : -1
  if (start > 0 && tag.endsWith(after) && start + before.length <= tag.length - after.length) return tag.slice(0, start).trim()
  return value
}

function tagFinding(subject: Subject, decision: FieldDecision, profile: StandardsProfile): Finding {
  const attr = findAttr(subject.element.attrs, 'tag')
  const base = { ruleId: 'column-tag', ruleLabel: 'TAG', property: 'tag', propertyLabel: 'TAG (micro help e descrição em filtros)', currentRaw: attr?.raw ?? null }
  if (attr && attr.reading === 'expression') return finding(subject, { ...base, status: 'nao-verificavel', current: attr.raw, reason: 'TAG por expressão: não é sobrescrito' })
  const current = attr ? attr.value : ''
  const informedTag = (decision.tag ?? '').trim()
  const informedF2 = (decision.f2 ?? '').trim()
  const suffix = informedF2 && profile.general.f2Suffix ? profile.general.f2Suffix.split('{descricao}').join(informedF2) : ''
  // TAG preenchido sem nada informado: conforme e nunca recalculado (não se corta nem se reescreve o texto).
  if (!informedTag && !suffix) {
    if (current.trim()) return finding(subject, { ...base, status: 'conforme', current, reason: 'TAG preenchido' })
    return needInfo(subject, { ...base, current: null, reason: 'TAG vazio: informe uma descrição amigável (não é gerada a partir do nome técnico)', needs: ['tag'] })
  }
  const description = informedTag || tagDescription(current, profile)
  if (!description) {
    return needInfo(subject, { ...base, current: current || null, reason: 'informe a descrição do campo para compor o TAG com a consulta F2', needs: ['tag'] })
  }
  const expected = `${description}${suffix}`
  if (expected === current) return finding(subject, { ...base, status: 'conforme', current, reason: 'TAG preenchido' })
  const encoded = encodeText(expected, attr?.raw ?? '""')
  const problem = controlWriteProblem(subject.element, 'tag') ?? (encoded.ok ? null : encoded.error)
  return finding(subject, {
    ...base,
    status: 'divergente',
    current: current || null,
    recommended: expected,
    recommendedRaw: encoded.ok ? encoded.raw : null,
    reason: informedTag ? `descrição informada por você${suffix ? ', com a consulta F2' : ''}` : 'complemento de consulta F2 informado por você',
    blocked: problem,
    change: problem || !encoded.ok ? null : { kind: 'control', itemKey: subject.element.id, name: 'tag', raw: encoded.raw },
  })
}

function familyFindings(subject: Subject, facts: ColumnFacts, rule: CategoryRule, family: EditFamily, decision: FieldDecision): Finding[] {
  const out: Finding[] = []
  for (const [name, value] of Object.entries(rule.properties)) {
    if (specAttr(name)?.family !== family) continue
    if (name.endsWith('.case') && decision.preserveCase) {
      out.push(finding(subject, { ruleId: `prop:${name}`, ruleLabel: specAttr(name)!.label, property: name, propertyLabel: specAttr(name)!.label, status: 'nao-aplicavel', reason: 'o campo preserva maiúsculas e minúsculas (exceção informada)' }))
      continue
    }
    out.push(specFinding(subject, `prop:${name}`, name, value, 'valor do perfil para o estilo'))
  }
  if (rule.limitFromSize && LIMIT_FAMILIES.includes(family)) {
    const name = `${family}.limit`
    const size = decision.size ?? facts.size
    if (size === null || size === undefined) {
      out.push(needInfo(subject, { ruleId: 'column-limit', ruleLabel: 'Limite', property: name, propertyLabel: 'Limite de caracteres', current: shown(findAttr(facts.element.attrs, name)?.raw ?? null), reason: 'o SRD não informa o tamanho do campo: informe o tamanho da coluna no banco', needs: ['size'] }))
    } else {
      out.push(specFinding(subject, 'column-limit', name, String(size), decision.size !== undefined ? 'tamanho informado por você' : `tamanho do campo no SRD (${facts.field?.type ?? ''})`))
    }
  }
  if (rule.requiredFromNullability && REQUIRED_FAMILIES.includes(family)) {
    const name = `${family}.required`
    if (!decision.nullable) {
      out.push(needInfo(subject, { ruleId: 'column-required', ruleLabel: 'Required', property: name, propertyLabel: 'Obrigatório (Required)', current: shown(findAttr(facts.element.attrs, name)?.raw ?? null), reason: 'o SRD não informa se a coluna aceita nulo: informe se é NOT NULL', needs: ['nullability'] }))
    } else {
      out.push(specFinding(subject, 'column-required', name, decision.nullable === 'not-null' ? 'yes' : 'no', decision.nullable === 'not-null' ? 'coluna NOT NULL (informado por você)' : 'coluna aceita nulo (informado por você)'))
    }
  }
  if (family === 'editmask' && rule.maskRequired) {
    const current = currentLiteral(facts.element, 'editmask.mask')
    if (current) out.push(finding(subject, { ruleId: 'column-mask', ruleLabel: 'Máscara', property: 'editmask.mask', propertyLabel: 'Máscara de edição', status: 'conforme', current, reason: 'máscara preenchida (não é conferida contra o tipo)' }))
    else if (decision.mask) out.push(specFinding(subject, 'column-mask', 'editmask.mask', decision.mask, 'máscara escolhida por você'))
    else out.push(needInfo(subject, { ruleId: 'column-mask', ruleLabel: 'Máscara', property: 'editmask.mask', propertyLabel: 'Máscara de edição', reason: 'a máscara nunca é deduzida do nome do campo: escolha ou informe a máscara', needs: ['mask'] }))
  }
  if (family === 'checkbox') {
    const on = currentLiteral(facts.element, 'checkbox.on')
    const off = currentLiteral(facts.element, 'checkbox.off')
    if (on && off) out.push(finding(subject, { ruleId: 'checkbox-values', ruleLabel: 'Valores da CheckBox', property: 'checkbox.on / checkbox.off', propertyLabel: 'Valores marcado/desmarcado', status: 'conforme', current: `${on} / ${off}`, reason: 'mapeamento declarado no SRD' }))
    else if (decision.checkbox?.on && decision.checkbox.off) {
      out.push(specFinding(subject, 'checkbox-on', 'checkbox.on', decision.checkbox.on, 'valor marcado informado por você'))
      out.push(specFinding(subject, 'checkbox-off', 'checkbox.off', decision.checkbox.off, 'valor desmarcado informado por você'))
    } else out.push(needInfo(subject, { ruleId: 'checkbox-values', ruleLabel: 'Valores da CheckBox', property: 'checkbox.on / checkbox.off', propertyLabel: 'Valores marcado/desmarcado', reason: 'informe o valor gravado para marcado e para desmarcado (nunca presumido)', needs: ['checkbox'] }))
  }
  if (family === 'dddw') {
    const parts: [string, string | undefined, string][] = [
      ['dddw.name', decision.dddw?.name, 'DataWindow da lista'],
      ['dddw.displaycolumn', decision.dddw?.displayColumn, 'Display Column (exibida)'],
      ['dddw.datacolumn', decision.dddw?.dataColumn, 'Data Column (gravada)'],
    ]
    const missing = parts.filter(([name]) => !currentLiteral(facts.element, name))
    if (missing.length === 0) out.push(finding(subject, { ruleId: 'dddw-config', ruleLabel: 'DropDownDW', property: 'dddw.name / displaycolumn / datacolumn', propertyLabel: 'Lista vinculada', status: 'conforme', current: parts.map(([name]) => currentLiteral(facts.element, name)).join(' / '), reason: 'referência declarada no SRD (a DataWindow auxiliar não é lida)' }))
    else if (missing.every(([, value]) => value)) for (const [name, value, label] of missing) out.push(specFinding(subject, `dddw:${name}`, name, value!, `${label} informada por você`))
    else out.push(needInfo(subject, { ruleId: 'dddw-config', ruleLabel: 'DropDownDW', property: 'dddw.name / displaycolumn / datacolumn', propertyLabel: 'Lista vinculada', reason: 'informe a DataWindow auxiliar, a coluna exibida e a coluna gravada (nunca inventadas)', needs: ['dddw'] }))
    if (decision.dddw?.percentWidth !== undefined) out.push(specFinding(subject, 'dddw-width', 'dddw.percentwidth', String(decision.dddw.percentWidth), 'largura informada por você'))
  }
  if (family === 'radiobuttons') {
    const columns = decision.radioColumns ?? rule.properties['radiobuttons.columns']
    if (columns !== undefined && rule.properties['radiobuttons.columns'] === undefined) out.push(specFinding(subject, 'radio-columns', 'radiobuttons.columns', String(columns), 'opções por linha informadas por você'))
  }
  return out
}

function styleFinding(
  subject: Subject,
  facts: ColumnFacts,
  rule: CategoryRule,
  family: EditFamily,
  decision: FieldDecision,
  category: FieldCategory,
  base: { ruleId: string; ruleLabel: string; property: string; propertyLabel: string; current: string | null },
): Finding {
  const recommended = FAMILY_LABELS[family]
  const reason = `padrão para ${CATEGORY_LABELS[category]}`
  const { values, needs } = derivedValues(facts, rule, family, decision)
  const missing = FAMILY_REQUIRED[family].filter((name) => !values.has(name))
  if (missing.length > 0) {
    return needInfo(subject, { ...base, recommended, reason: `${reason}; para trocar o estilo faltam: ${missing.join(', ')}`, needs: needs.length > 0 ? needs : ['category'] })
  }
  const problem = familyProblem(subject.element.keyword, subject.element.attrs ?? [], family)
  const encoded: SpecValue[] = []
  let encodeProblem: string | null = null
  for (const [name, value] of values) {
    const spec = specAttr(name)!
    const result = encodeSpec(spec.kind, spec.name, value)
    if (!result.ok) {
      encodeProblem = `${name}: ${result.error}`
      break
    }
    encoded.push({ name: spec.name, raw: result.raw })
  }
  const blocked = problem ?? encodeProblem
  const pending = needs.length > 0 ? `; depois da troca ainda faltará: ${needs.join(', ')}` : ''
  return finding(subject, {
    ...base,
    status: 'divergente',
    recommended,
    recommendedRaw: encoded.map((value) => `${value.name}=${value.raw}`).join(' '),
    reason: `${reason}. A Column é recriada com os mesmos atributos, sem os do estilo anterior${pending}`,
    blocked,
    needs,
    change: blocked ? null : { kind: 'style', itemKey: subject.element.id, family, values: encoded },
  })
}

function formatFinding(subject: Subject, decision: FieldDecision): Finding {
  const attr = findAttr(subject.element.attrs, 'format')
  const base = { ruleId: 'column-format', ruleLabel: 'Formato de exibição', property: 'format', propertyLabel: 'Formato de exibição (Format)', currentRaw: attr?.raw ?? null }
  if (attr && attr.reading === 'expression') return finding(subject, { ...base, status: 'nao-verificavel', current: attr.raw, reason: 'formato por expressão: não é sobrescrito' })
  const current = attr ? attr.value : null
  if (!isGeneral(current)) return finding(subject, { ...base, status: 'conforme', current, reason: 'formato preenchido (a apresentação não depende da configuração regional); a edição continua livre' })
  if (!decision.format) {
    return needInfo(subject, { ...base, current, reason: 'valores precisam de Format preenchido para não depender da configuração regional; escolha o formato (não é Edit Mask)', needs: ['format'] })
  }
  const encoded = encodeText(decision.format, attr?.raw ?? '""')
  const problem = controlWriteProblem(subject.element, 'format') ?? (encoded.ok ? null : encoded.error)
  return finding(subject, {
    ...base,
    status: 'divergente',
    current,
    recommended: decision.format,
    recommendedRaw: encoded.ok ? encoded.raw : null,
    reason: 'formato escolhido por você; controla só a exibição',
    blocked: problem,
    change: problem || !encoded.ok ? null : { kind: 'control', itemKey: subject.element.id, name: 'format', raw: encoded.raw },
  })
}

function tableFinding(subject: Subject, field: DataField, name: TableSpecAttr, base: Omit<FindingInput, 'status' | 'reason'>, text: string, shownText: string, reason: string): Finding {
  const encoded = name === 'validationmsg' ? encodeMessage(text) : encodeText(text, '""')
  return finding(subject, {
    ...base,
    status: 'divergente',
    recommended: shownText,
    recommendedRaw: encoded.ok ? encoded.raw : null,
    reason,
    blocked: encoded.ok ? null : encoded.error,
    change: encoded.ok ? { kind: 'table', fieldIndex: field.index, name, raw: encoded.raw } : null,
  })
}

function initialFinding(subject: Subject, facts: ColumnFacts, field: DataField, category: FieldCategory | null, decision: FieldDecision, profile: StandardsProfile): Finding {
  const raw = tableRaw(field, 'initial')
  const current = tableValue(field, 'initial')
  const base = { ruleId: 'column-initial', ruleLabel: 'Valor inicial', property: 'initial', propertyLabel: 'Valor inicial (Initial)', currentRaw: raw, current: current || null }
  if (category === 'yes-no') {
    const on = currentLiteral(facts.element, 'checkbox.on') || decision.checkbox?.on
    const off = currentLiteral(facts.element, 'checkbox.off') || decision.checkbox?.off
    if (!on || !off) return needInfo(subject, { ...base, reason: 'o valor inicial depende do mapeamento marcado/desmarcado, ainda não informado', needs: ['checkbox'] })
    if (current === on || current === off) return finding(subject, { ...base, status: 'conforme', reason: `corresponde a ${current === on ? 'marcado' : 'desmarcado'}` })
    if (decision.initial === on || decision.initial === off) {
      return tableFinding(subject, field, 'initial', base, decision.initial, decision.initial, `estado inicial ${decision.initial === on ? 'marcado' : 'desmarcado'}, informado por você`)
    }
    return needInfo(subject, { ...base, reason: `escolha o estado inicial: ${on} (marcado) ou ${off} (desmarcado)`, needs: ['initial'] })
  }
  if (category === 'numeric-value' && profile.initial.zeroForNumericValues) {
    if (current) return finding(subject, { ...base, status: 'conforme', reason: 'valor inicial preenchido (não é sobrescrito)' })
    return tableFinding(subject, field, 'initial', base, '0', '0', 'valores iniciam em zero, conforme o perfil')
  }
  return finding(subject, { ...base, status: 'nao-aplicavel', reason: category ? 'o perfil não recomenda valor inicial para esta categoria' : 'depende da classificação do campo' })
}

function validationFinding(subject: Subject, facts: ColumnFacts, field: DataField, decision: FieldDecision, profile: StandardsProfile, required: boolean, fieldNames: readonly string[]): Finding {
  const raw = tableRaw(field, 'validation')
  const current = tableValue(field, 'validation')
  const base = { ruleId: 'column-validation', ruleLabel: 'Validação', property: 'validation', propertyLabel: 'Regra de validação (Validation Expression)', currentRaw: raw, current: current || null }
  const v = profile.validation
  const byEditable = v.requireForEditable && facts.editable.value === true
  const byRequired = v.requireForRequired && required
  if (current) return finding(subject, { ...base, status: 'conforme', reason: 'expressão existente preservada: nunca é sobrescrita pelos padrões' })
  if (!byEditable && !byRequired) {
    if (v.requireForRequired && !decision.nullable) return needInfo(subject, { ...base, reason: 'a obrigatoriedade depende de saber se a coluna é NOT NULL', needs: ['nullability'] })
    if (v.requireForEditable && facts.editable.value === null) return finding(subject, { ...base, status: 'nao-verificavel', reason: `editabilidade não verificável: ${facts.editable.reason}` })
    return finding(subject, { ...base, status: 'nao-aplicavel', reason: v.requireForEditable ? 'Column não editável e não obrigatória' : 'Column não obrigatória' })
  }
  const why = byRequired ? 'Column obrigatória' : 'Column editável'
  const choice = decision.validation
  if (!choice) return needInfo(subject, { ...base, reason: `${why}: escolha a regra que corresponde à necessidade do campo (nunca escolhida só pelo tipo)`, needs: ['validation'] })
  let built
  if ('custom' in choice) built = checkCustomExpression(choice.custom)
  else {
    const template = v.templates.find((candidate) => candidate.id === choice.templateId)
    built = template ? buildExpression(template, choice.params, fieldNames) : { ok: false as const, error: 'modelo inexistente no perfil' }
  }
  if (!built.ok) return needInfo(subject, { ...base, reason: built.error, needs: ['validation'] })
  const text = decision.allowNull && v.nullableWrapper ? wrapNullable(v.nullableWrapper, built.text) : built.text
  return tableFinding(subject, field, 'validation', base, text, text, `${why}; regra escolhida por você`)
}

function messageFinding(subject: Subject, facts: ColumnFacts, field: DataField, decision: FieldDecision, profile: StandardsProfile, required: boolean): Finding {
  const raw = tableRaw(field, 'validationmsg')
  const current = tableValue(field, 'validationmsg')
  const base = { ruleId: 'column-message', ruleLabel: 'Mensagem de validação', property: 'validationmsg', propertyLabel: 'Mensagem de validação', currentRaw: raw, current: current ? messageText(current) : null }
  const v = profile.validation
  const isDate = facts.dataKind === 'date' || facts.dataKind === 'datetime'
  const applies = (v.messageForRequired && required) || (v.messageForDates && isDate)
  if (current) return finding(subject, { ...base, status: 'conforme', reason: 'mensagem existente preservada' })
  if (!applies) {
    if (v.messageForRequired && !decision.nullable) return needInfo(subject, { ...base, reason: 'a mensagem é obrigatória para colunas NOT NULL: informe a nulidade', needs: ['nullability'] })
    return finding(subject, { ...base, status: 'nao-aplicavel', reason: 'nem obrigatória nem data' })
  }
  const why = required ? 'Column obrigatória' : 'campo de data'
  let text: string | null = null
  let error: string | null = null
  if (decision.message) {
    const checked = checkMessage(decision.message)
    if (checked.ok) text = checked.text
    else error = checked.error
  } else if (decision.messageTemplateId) {
    const template = v.messageTemplates.find((candidate) => candidate.id === decision.messageTemplateId)
    const description = (decision.tag ?? '').trim() || tagDescription(currentLiteral(facts.element, 'tag'), profile)
    const built = template ? buildMessage(template, description) : { ok: false as const, error: 'modelo inexistente no perfil' }
    if (built.ok) text = built.text
    else error = built.error
  }
  if (!text) return needInfo(subject, { ...base, reason: error ?? `${why}: escreva ou escolha uma mensagem que diga o campo e o problema`, needs: ['message'] })
  return tableFinding(subject, field, 'validationmsg', base, text, text, `${why}; mensagem revisada por você`)
}

// ── Regras do DataWindow e dos Texts ─────────────────────────────────────────

function presentationOf(document: LabDocument, decisions: Decisions): 'freeform' | 'tabular' | 'grid' | null {
  const dw = document.elements.find((element) => element.category === 'document')
  const processing = dw ? findAttr(dw.attrs, 'processing') : null
  if (processing && processing.value === '1') return 'grid'
  return decisions.presentation ?? null
}

function generalFindings(input: AnalysisInput, presentation: 'freeform' | 'tabular' | 'grid' | null): Finding[] {
  const g = input.profile.general
  const out: Finding[] = []
  const dw = input.document.elements.find((element) => element.category === 'document' && element.keyword.toLowerCase() === 'datawindow')
  if (g.dataWindowColor !== null && dw) {
    out.push(codeFinding({ id: dw.id, label: 'DataWindow', element: dw }, 'dw-color', 'Cor de fundo do DataWindow', 'color', 'Cor de fundo do DataWindow', g.dataWindowColor, 'cor de fundo padrão do DataWindow'))
  }
  if (g.textBorderFreeform === null && g.textBorderTabular === null) return out
  const texts = input.document.elements.filter((element) => element.control === 'text')
  for (const text of texts) {
    const subject: Subject = { id: text.id, label: text.name ?? text.id, element: text }
    const base = { ruleId: 'text-border', ruleLabel: 'Borda dos Texts', property: 'border', propertyLabel: 'Borda' }
    if (presentation === 'grid') out.push(finding(subject, { ...base, status: 'nao-aplicavel', reason: 'DataWindow Grid (processing=1)' }))
    else if (presentation === null) out.push(needInfo(subject, { ...base, reason: 'o SRD não distingue FreeForm de Tabular: informe o estilo do DataWindow', needs: ['presentation'] }))
    else {
      const expected = presentation === 'freeform' ? g.textBorderFreeform : g.textBorderTabular
      if (expected === null) out.push(finding(subject, { ...base, status: 'nao-aplicavel', reason: 'o perfil não define a borda para este estilo' }))
      else out.push(codeFinding(subject, base.ruleId, base.ruleLabel, 'border', 'Borda', expected, presentation === 'freeform' ? 'DataWindow FreeForm' : 'DataWindow Tabular'))
    }
  }
  return out
}

// ── Relatório ────────────────────────────────────────────────────────────────

const ORDER: readonly FindingStatus[] = ['divergente', 'requer-informacao', 'nao-verificavel', 'conforme', 'nao-aplicavel']

function worst(findings: readonly Finding[]): FindingStatus {
  for (const status of ORDER.slice(0, 3)) if (findings.some((item) => item.status === status)) return status
  return 'conforme'
}

export function isSafe(item: Finding): boolean {
  return item.status === 'divergente' && item.change !== null && item.blocked === null
}

export function analyze(input: AnalysisInput): StandardsReport {
  const fields = dataFields(input.document)
  const fieldNames = fields.flatMap((field) => (field.name ? [field.name] : []))
  const columns = input.document.elements
    .filter((element) => element.control === 'column')
    .filter((element) => !input.onlyColumn || element.name?.toLowerCase() === input.onlyColumn.toLowerCase())
    .map((element) => analyzeColumn(element, fields.find((field) => field.id === element.tableColumnId) ?? null, input, fieldNames))
  const presentation = presentationOf(input.document, input.decisions)
  const general = input.onlyColumn ? [] : generalFindings(input, presentation)
  const all = [...columns.flatMap((column) => column.findings), ...general]
  return {
    columns,
    general,
    presentation,
    summary: {
      columns: columns.length,
      conformes: columns.filter((column) => column.status === 'conforme').length,
      divergentes: columns.filter((column) => column.status === 'divergente').length,
      requerInformacao: columns.filter((column) => column.status === 'requer-informacao').length,
      naoVerificaveis: columns.filter((column) => column.status === 'nao-verificavel').length,
      regrasNaoAplicaveis: all.filter((item) => item.status === 'nao-aplicavel').length,
      seguras: all.filter(isSafe).length,
    },
  }
}

/** Modelos de validação e de mensagem do perfil que servem ao campo. */
export function templatesForColumn(report: ColumnReport, profile: StandardsProfile) {
  const kind = templateKindOf(report.facts.dataKind)
  return { validation: templatesFor(profile.validation.templates, kind), messages: templatesFor(profile.validation.messageTemplates, kind) }
}
