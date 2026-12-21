import type { ElementCategory, LabAttr, LabElement } from '../model/types'
import { hasHexMarker } from '../model/values'
import { isFaithfulConditional, isFaithfulText, isIntegerRaw, isSwitchRaw } from './codecs'

/**
 * Catálogo experimental de propriedades editáveis e matriz de suporte por tipo de elemento.
 *
 * O catálogo diz só **como editar** um atributo (inteiro, texto, expressão...). Não impõe faixas
 * de valores do PowerBuilder, não traduz códigos (cores, alinhamento, borda) e não oferece listas
 * de opções: nenhuma enumeração está comprovada no repositório. A única exceção de significado é
 * `visible` 0/1, que o laboratório já lia antes desta etapa.
 *
 * Quando a forma do valor no arquivo não corresponde ao editor previsto, o atributo é editado
 * como valor bruto; quando nem isso é seguro, fica somente leitura com o motivo.
 */

export type EditorKind = 'integer' | 'text' | 'longtext' | 'expression' | 'conditional' | 'switch' | 'raw'

export type PropertyGroup = 'geometry' | 'content' | 'font' | 'appearance' | 'visibility' | 'other' | 'readonly'

export const GROUP_LABELS: Record<PropertyGroup, string> = {
  geometry: 'Posição e tamanho',
  content: 'Conteúdo',
  font: 'Fonte',
  appearance: 'Aparência',
  visibility: 'Visibilidade',
  other: 'Outros atributos',
  readonly: 'Somente leitura',
}

export const GROUP_ORDER: readonly PropertyGroup[] = ['geometry', 'content', 'font', 'appearance', 'visibility', 'other', 'readonly']

interface PropertyDef {
  readonly label: string
  readonly group: PropertyGroup
  /** Editor previsto quando o valor tem a forma esperada. */
  readonly editor: 'integer' | 'text' | 'longtext' | 'expression' | 'switch'
  readonly hint?: string
}

const COLOR_HINT = 'Número como está no SRD, sem conversão de cor (V-04 pendente)'
const CODE_HINT = 'Código numérico do SRD; o laboratório não traduz os valores'
const UNIT_HINT = 'Unidades do SRD, sem conversão (V-03 pendente)'

/** Atributos de controles. Chave em minúsculas. */
const CONTROL_PROPERTIES: Record<string, PropertyDef> = {
  x: { label: 'X', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  y: { label: 'Y', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  width: { label: 'Largura', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  height: { label: 'Altura', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  x1: { label: 'X1', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  y1: { label: 'Y1', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  x2: { label: 'X2', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  y2: { label: 'Y2', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  text: { label: 'Texto', group: 'content', editor: 'longtext' },
  expression: { label: 'Expressão', group: 'content', editor: 'expression', hint: 'Editada como texto; não é avaliada' },
  format: { label: 'Formato', group: 'content', editor: 'text' },
  filename: { label: 'Arquivo da imagem', group: 'content', editor: 'text', hint: 'A imagem não é carregada' },
  'font.face': { label: 'Fonte', group: 'font', editor: 'text' },
  'font.height': { label: 'Tamanho (font.height)', group: 'font', editor: 'integer', hint: 'Valor do SRD, sem conversão' },
  'font.weight': { label: 'Peso (font.weight)', group: 'font', editor: 'integer', hint: CODE_HINT },
  'font.italic': { label: 'Itálico (font.italic)', group: 'font', editor: 'integer', hint: CODE_HINT },
  'font.underline': { label: 'Sublinhado (font.underline)', group: 'font', editor: 'integer', hint: CODE_HINT },
  'font.strikethrough': { label: 'Tachado (font.strikethrough)', group: 'font', editor: 'integer', hint: CODE_HINT },
  'font.family': { label: 'font.family', group: 'font', editor: 'integer', hint: CODE_HINT },
  'font.pitch': { label: 'font.pitch', group: 'font', editor: 'integer', hint: CODE_HINT },
  'font.charset': { label: 'font.charset', group: 'font', editor: 'integer', hint: CODE_HINT },
  alignment: { label: 'Alinhamento', group: 'appearance', editor: 'integer', hint: CODE_HINT },
  color: { label: 'Cor do texto/traço', group: 'appearance', editor: 'integer', hint: COLOR_HINT },
  'background.color': { label: 'Cor de fundo', group: 'appearance', editor: 'integer', hint: COLOR_HINT },
  'background.mode': { label: 'background.mode', group: 'appearance', editor: 'integer', hint: CODE_HINT },
  border: { label: 'Borda', group: 'appearance', editor: 'integer', hint: CODE_HINT },
  'pen.color': { label: 'Cor do traço', group: 'appearance', editor: 'integer', hint: COLOR_HINT },
  'pen.width': { label: 'Espessura do traço', group: 'appearance', editor: 'integer', hint: UNIT_HINT },
  'pen.style': { label: 'pen.style', group: 'appearance', editor: 'integer', hint: CODE_HINT },
  'brush.color': { label: 'Cor do preenchimento', group: 'appearance', editor: 'integer', hint: COLOR_HINT },
  'brush.hatch': { label: 'brush.hatch', group: 'appearance', editor: 'integer', hint: CODE_HINT },
  visible: { label: 'Visível', group: 'visibility', editor: 'switch', hint: '1 visível, 0 oculto na execução' },
}

const BAND_PROPERTIES: Record<string, PropertyDef> = {
  height: { label: 'Altura', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  color: { label: 'Cor', group: 'appearance', editor: 'integer', hint: COLOR_HINT },
}

const GROUP_PROPERTIES: Record<string, PropertyDef> = {
  'header.height': { label: 'Altura do header', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  'trailer.height': { label: 'Altura do trailer', group: 'geometry', editor: 'integer', hint: UNIT_HINT },
  'header.color': { label: 'Cor do header', group: 'appearance', editor: 'integer', hint: COLOR_HINT },
  'trailer.color': { label: 'Cor do trailer', group: 'appearance', editor: 'integer', hint: COLOR_HINT },
}

/** Atributos que nunca são editados, em qualquer elemento, com o motivo. */
const PROTECTED: readonly { readonly match: (name: string) => boolean; readonly reason: string }[] = [
  { match: (n) => n === 'name', reason: 'identidade do objeto, citada por expressões e scripts: renomear não é suportado' },
  { match: (n) => n === 'band', reason: 'mudar de banda é alteração estrutural, fora da edição experimental' },
  { match: (n) => n === 'id', reason: 'liga o controle à coluna da fonte de dados; nunca renumerar (RN-02)' },
  {
    match: (n) =>
      ['retrieve', 'dbname', 'updatewhereclause', 'update', 'key'].includes(n) ||
      ['print.', 'htmlgen', 'export.', 'tooltip.', 'gradient.'].some((prefix) => n.startsWith(prefix)),
    reason: 'atributo a preservar intacto (doc 02 §4)',
  },
]

/** Matriz de suporte: o que cada tipo de elemento permite editar. */
export interface ElementSupport {
  /** Há atributos editáveis neste tipo. */
  readonly editable: boolean
  /** Atributos fora do catálogo podem ser editados como valor bruto. */
  readonly rawOthers: boolean
  readonly properties: Record<string, PropertyDef>
  /** Por que o elemento, ou os atributos fora do catálogo, não são editáveis. */
  readonly reason: string | null
}

const READ_ONLY_REASONS: Partial<Record<ElementCategory, string>> = {
  metadata: 'metadado de exportação: preservado sem edição',
  document: 'opções gerais do DataWindow (unidades, processamento): alteração estrutural fora da edição experimental',
  table: 'fonte de dados (colunas, SQL): preservada sem edição (doc 02 §4, RN-02)',
  'table-column': 'definição de coluna da fonte de dados: preservada sem edição (RN-02)',
  unrepresented: 'tipo sem representação no laboratório: preservado sem edição',
  other: 'instrução não interpretada pelo laboratório: preservada sem edição',
}

export function supportOf(element: LabElement): ElementSupport {
  if (element.category === 'control') {
    return { editable: true, rawOthers: true, properties: CONTROL_PROPERTIES, reason: null }
  }
  if (element.category === 'band') {
    return { editable: true, rawOthers: false, properties: BAND_PROPERTIES, reason: 'atributo de banda fora do catálogo experimental' }
  }
  if (element.category === 'group') {
    return { editable: true, rawOthers: false, properties: GROUP_PROPERTIES, reason: 'atributo de grupo fora do catálogo experimental (quebra e nível são estruturais)' }
  }
  return { editable: false, rawOthers: false, properties: {}, reason: READ_ONLY_REASONS[element.category] ?? 'sem edição' }
}

export type FieldEditor =
  | { readonly kind: EditorKind }
  | { readonly kind: 'readonly'; readonly reason: string }

export interface FieldModel {
  readonly attrIndex: number
  readonly name: string
  readonly label: string
  readonly group: PropertyGroup
  readonly raw: string
  readonly editor: FieldEditor
  readonly hint: string | null
}

/** Campos do painel para o elemento, na ordem do arquivo dentro de cada grupo. */
export function fieldsOf(element: LabElement): FieldModel[] {
  const support = supportOf(element)
  return (element.attrs ?? []).map((attr, attrIndex) => fieldOf(attr, attrIndex, support))
}

function fieldOf(attr: LabAttr, attrIndex: number, support: ElementSupport): FieldModel {
  const lower = attr.name.toLowerCase()
  const def = support.properties[lower]
  const base = { attrIndex, name: attr.name, raw: attr.raw, label: def?.label ?? attr.name, hint: def?.hint ?? null }
  const readonly = (reason: string): FieldModel => ({ ...base, group: 'readonly', editor: { kind: 'readonly', reason } })

  if (!support.editable) return readonly(support.reason ?? 'sem edição')
  const guard = PROTECTED.find((rule) => rule.match(lower))
  if (guard) return readonly(guard.reason)
  if (hasHexMarker(attr.raw)) return readonly('contém $$HEX$$ não decodificado (V-05 pendente)')
  if (attr.raw.startsWith('(')) return readonly('valor composto entre parênteses: edição sem suporte seguro')
  if (!def && !support.rawOthers) return readonly(support.reason ?? 'fora do catálogo')

  const group = def?.group ?? 'other'
  // Valor padrão + expressão: editado em duas partes, sem avaliação.
  if (attr.reading === 'expression') {
    return { ...base, group, editor: { kind: isFaithfulConditional(attr.raw) ? 'conditional' : 'raw' } }
  }
  if (!def) return { ...base, group, editor: { kind: 'raw' } }

  switch (def.editor) {
    case 'integer':
      return { ...base, group, editor: { kind: isIntegerRaw(attr.raw) ? 'integer' : 'raw' } }
    case 'switch':
      return { ...base, group, editor: { kind: isSwitchRaw(attr.raw) ? 'switch' : 'raw' } }
    case 'text':
    case 'longtext':
    case 'expression':
      return { ...base, group, editor: { kind: isFaithfulText(attr.raw) ? def.editor : 'raw' } }
  }
}
