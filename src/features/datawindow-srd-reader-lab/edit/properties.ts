import type { ElementCategory, LabAttr, LabElement } from '../model/types'
import { hasHexMarker } from '../model/values'
import { isSpecInsertable } from './column-spec'
import {
  decodeInteger,
  decodeText,
  encodeInteger,
  encodeSwitch,
  encodeText,
  isFaithfulConditional,
  isFaithfulText,
  isIntegerRaw,
  isSwitchRaw,
  type CodecResult,
} from './codecs'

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

export type PropertyGroup = 'geometry' | 'content' | 'font' | 'appearance' | 'behavior' | 'editstyle' | 'visibility' | 'other' | 'readonly'

export const GROUP_LABELS: Record<PropertyGroup, string> = {
  geometry: 'Posição e tamanho',
  content: 'Conteúdo',
  font: 'Fonte',
  appearance: 'Aparência',
  behavior: 'Comportamento',
  editstyle: 'Estilo de edição',
  visibility: 'Visibilidade',
  other: 'Outros atributos',
  readonly: 'Somente leitura',
}

export const GROUP_ORDER: readonly PropertyGroup[] = ['geometry', 'content', 'font', 'appearance', 'behavior', 'editstyle', 'visibility', 'other', 'readonly']

interface PropertyDef {
  readonly label: string
  readonly group: PropertyGroup
  /** Editor previsto quando o valor tem a forma esperada. */
  readonly editor: 'integer' | 'text' | 'longtext' | 'expression' | 'switch' | 'raw'
  readonly hint?: string
  /**
   * Tipos de controle em que a definição vale (edição contextual). Em outro tipo, o atributo
   * aparece como "outro atributo", com valor bruto.
   */
  readonly kinds?: readonly string[]
}

const COLOR_HINT = 'Número como está no SRD, sem conversão de cor (V-04 pendente)'
const CODE_HINT = 'Código numérico do SRD; o laboratório não traduz os valores'
const UNIT_HINT = 'Valor nativo do SRD, gravado sem conversão; o desenho converte para a tela'
/**
 * Códigos de traço e preenchimento segundo o DataWindow Reference (Pen.Style, Brush.Hatch). O
 * desenho os usa só como aproximação; a gravação é sempre o número informado, sem tradução.
 */
const PEN_STYLE_HINT = '0 contínuo, 1 tracejado, 2 pontilhado, 3 traço e ponto, 4 traço e dois pontos, 5 sem traço (DataWindow Reference); gravado como está'
const BRUSH_HATCH_HINT = '0 horizontal, 1 diagonal ascendente, 2 vertical, 3 cruz, 4 diagonal descendente, 5 cruz diagonal, 6 sólido, 7 transparente (DataWindow Reference); gravado como está'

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
  expression: { label: 'Expressão', group: 'content', editor: 'expression', hint: 'Editada como texto; não é avaliada', kinds: ['compute'] },
  format: { label: 'Formato', group: 'content', editor: 'text', hint: 'Máscara de exibição, gravada como está; não é aplicada no desenho', kinds: ['column', 'compute'] },
  filename: { label: 'Arquivo da imagem', group: 'content', editor: 'text', hint: 'A imagem não é carregada', kinds: ['bitmap', 'button'] },
  tag: { label: 'Tag', group: 'other', editor: 'text' },
  tabsequence: {
    label: 'Ordem de tabulação (tabsequence)',
    group: 'behavior',
    editor: 'integer',
    hint: '0 fica fora da ordem de tabulação (TabSequence); o laboratório não reordena os demais',
    kinds: ['column', 'compute', 'button'],
  },
  protect: { label: 'Protegido (protect)', group: 'behavior', editor: 'switch', hint: '1 protegido, 0 editável (Protect)', kinds: ['column'] },
  action: { label: 'Ação (action)', group: 'behavior', editor: 'integer', hint: `${CODE_HINT}. Copiada do modelo ao criar: revise`, kinds: ['button'] },
  'edit.limit': { label: 'Limite de caracteres (edit.limit)', group: 'editstyle', editor: 'integer', hint: 'Valor do SRD, sem interpretação', kinds: ['column'] },
  'font.face': { label: 'Fonte', group: 'font', editor: 'text' },
  'font.height': { label: 'Tamanho (font.height)', group: 'font', editor: 'integer', hint: 'Negativo: pontos; positivo: unidade do DataWindow. Gravado como está' },
  'font.weight': { label: 'Peso (font.weight)', group: 'font', editor: 'integer', hint: CODE_HINT },
  'font.italic': { label: 'Itálico (font.italic)', group: 'font', editor: 'switch', hint: '1 ativo, 0 inativo (Font.property)' },
  'font.underline': { label: 'Sublinhado (font.underline)', group: 'font', editor: 'switch', hint: '1 ativo, 0 inativo (Font.property)' },
  'font.strikethrough': { label: 'Tachado (font.strikethrough)', group: 'font', editor: 'switch', hint: '1 ativo, 0 inativo (Font.property)' },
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
  'pen.style': { label: 'Estilo do traço (pen.style)', group: 'appearance', editor: 'integer', hint: PEN_STYLE_HINT },
  'brush.color': { label: 'Cor do preenchimento', group: 'appearance', editor: 'integer', hint: COLOR_HINT },
  'brush.hatch': { label: 'Preenchimento (brush.hatch)', group: 'appearance', editor: 'integer', hint: BRUSH_HATCH_HINT },
  ellipseheight: { label: 'Raio vertical dos cantos (ellipseheight)', group: 'appearance', editor: 'integer', hint: UNIT_HINT, kinds: ['roundrectangle'] },
  ellipsewidth: { label: 'Raio horizontal dos cantos (ellipsewidth)', group: 'appearance', editor: 'integer', hint: UNIT_HINT, kinds: ['roundrectangle'] },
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
  { match: (n) => n === 'band', reason: 'alteração estrutural: use "Mudar de banda", que confere a banda de destino e ajusta a posição' },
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
  return (element.attrs ?? []).map((attr, attrIndex) => fieldOf(attr, attrIndex, support, element.control))
}

/**
 * Prefixos dos atributos de estilo de edição de Column (doc 02: edit, editmask, ddlb, dddw,
 * checkbox, radiobuttons). Fonte única: o painel e a escolha de modelos (`templates.ts`) usam esta lista.
 */
export const EDIT_STYLE_PREFIXES: readonly string[] = ['edit.', 'editmask.', 'ddlb.', 'dddw.', 'checkbox.', 'radiobuttons.']

/** Atributos de estilo de edição sem definição própria: agrupados, editados como valor bruto. */
const EDIT_STYLE_DEF: PropertyDef = {
  label: '',
  group: 'editstyle',
  editor: 'raw',
  hint: 'Estilo de edição da coluna: valor como está no SRD; o laboratório não interpreta as opções',
  kinds: ['column'],
}

/** Definição do atributo para o tipo de controle, ou nenhuma (edição contextual centralizada). */
function definitionFor(support: ElementSupport, lower: string, control: string | null): PropertyDef | undefined {
  const exact = support.properties[lower]
  const def = exact ?? (EDIT_STYLE_PREFIXES.some((prefix) => lower.startsWith(prefix)) && support.rawOthers ? EDIT_STYLE_DEF : undefined)
  if (!def) return undefined
  if (def.kinds && (!control || !def.kinds.includes(control))) return undefined
  return def
}

function fieldOf(attr: LabAttr, attrIndex: number, support: ElementSupport, control: string | null): FieldModel {
  const lower = attr.name.toLowerCase()
  const def = definitionFor(support, lower, control)
  const base = { attrIndex, name: attr.name, raw: attr.raw, label: def?.label || attr.name, hint: def?.hint ?? null }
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
    case 'raw':
      return { ...base, group, editor: { kind: 'raw' } }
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

// ── Etapa 5: catálogo de inclusão e compatibilidade para edição em lote ───────

/**
 * Atributo do catálogo de inclusão e de edição em lote. Fonte única da compatibilidade: um
 * atributo só aparece para vários elementos se todos os tipos selecionados estiverem em `kinds`,
 * e só pode ser **acrescentado** a um controle cujo tipo esteja em `insertable`.
 *
 * Regra de serialização da inclusão: valor entre aspas (`nome="valor"`), ao fim dos atributos da
 * instrução, com o espaço e o separador do último atributo. Nenhum valor padrão é gravado: a
 * inclusão sempre leva o valor escolhido pelo usuário.
 */
export interface CatalogEntry {
  /** Nome no SRD, em minúsculas, como o PowerBuilder exporta. */
  readonly name: string
  readonly label: string
  readonly group: PropertyGroup
  readonly editor: 'integer' | 'text' | 'switch'
  /** Tipos em que o atributo é editável (existente). */
  readonly kinds: readonly ControlKind[]
  /** Tipos em que o atributo pode ser incluído quando ausente; vazio = só existente. */
  readonly insertable: readonly ControlKind[]
  readonly hint: string | null
  /** Restrição conhecida, mostrada junto do campo. */
  readonly restriction: string | null
}

type ControlKind = NonNullable<LabElement['control']>

const TEXTUAL: readonly ControlKind[] = ['text', 'column', 'compute']
/** Controles ligados a dados ou expressões. */
const DATA: readonly ControlKind[] = ['column', 'compute']
const BOXES: readonly ControlKind[] = ['text', 'column', 'compute', 'rectangle', 'roundrectangle', 'ellipse', 'bitmap', 'button', 'groupbox']
const SHAPES: readonly ControlKind[] = ['rectangle', 'roundrectangle', 'ellipse']
const PEN: readonly ControlKind[] = ['line', ...SHAPES]
const FLAG_HINT = '1 ativo, 0 inativo (DataWindow Reference, Font.property)'

/**
 * Inclusão: só atributos de apresentação documentados no DataWindow Reference do PowerBuilder
 * 2022 (Font.property, Alignment, Color, Background.Color, Border, Visible) e listados no
 * doc 03 §2.6 para Text, Column e Compute. Ficam fora da inclusão `font.family`, `font.pitch`,
 * `font.charset`, `background.mode`, `pen.*` e `brush.*`: sem certeza de valores e combinações.
 */
export const CATALOG: readonly CatalogEntry[] = [
  { name: 'x', label: 'X', group: 'geometry', editor: 'integer', kinds: BOXES, insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'y', label: 'Y', group: 'geometry', editor: 'integer', kinds: BOXES, insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'width', label: 'Largura', group: 'geometry', editor: 'integer', kinds: BOXES, insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'height', label: 'Altura', group: 'geometry', editor: 'integer', kinds: BOXES, insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'x1', label: 'X1', group: 'geometry', editor: 'integer', kinds: ['line'], insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'y1', label: 'Y1', group: 'geometry', editor: 'integer', kinds: ['line'], insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'x2', label: 'X2', group: 'geometry', editor: 'integer', kinds: ['line'], insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'y2', label: 'Y2', group: 'geometry', editor: 'integer', kinds: ['line'], insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'font.face', label: 'Fonte', group: 'font', editor: 'text', kinds: TEXTUAL, insertable: TEXTUAL, hint: 'Nome da fonte', restriction: null },
  {
    name: 'font.height',
    label: 'Tamanho (font.height)',
    group: 'font',
    editor: 'integer',
    kinds: TEXTUAL,
    insertable: TEXTUAL,
    hint: 'Negativo: pontos; positivo: unidade do DataWindow. Gravado como está',
    restriction: null,
  },
  { name: 'font.weight', label: 'Peso (font.weight)', group: 'font', editor: 'integer', kinds: TEXTUAL, insertable: TEXTUAL, hint: '400 normal, 700 negrito (Font.property)', restriction: null },
  { name: 'font.italic', label: 'Itálico (font.italic)', group: 'font', editor: 'switch', kinds: TEXTUAL, insertable: TEXTUAL, hint: FLAG_HINT, restriction: null },
  { name: 'font.underline', label: 'Sublinhado (font.underline)', group: 'font', editor: 'switch', kinds: TEXTUAL, insertable: TEXTUAL, hint: FLAG_HINT, restriction: null },
  { name: 'font.strikethrough', label: 'Tachado (font.strikethrough)', group: 'font', editor: 'switch', kinds: TEXTUAL, insertable: TEXTUAL, hint: FLAG_HINT, restriction: null },
  { name: 'alignment', label: 'Alinhamento', group: 'appearance', editor: 'integer', kinds: TEXTUAL, insertable: TEXTUAL, hint: CODE_HINT, restriction: null },
  { name: 'color', label: 'Cor do texto', group: 'appearance', editor: 'integer', kinds: TEXTUAL, insertable: TEXTUAL, hint: COLOR_HINT, restriction: null },
  {
    name: 'background.color',
    label: 'Cor de fundo',
    group: 'appearance',
    editor: 'integer',
    kinds: TEXTUAL,
    insertable: TEXTUAL,
    hint: COLOR_HINT,
    restriction: 'Só aparece no PowerBuilder com fundo opaco (background.mode), que o laboratório não inclui',
  },
  { name: 'border', label: 'Borda', group: 'appearance', editor: 'integer', kinds: TEXTUAL, insertable: TEXTUAL, hint: CODE_HINT, restriction: null },
  {
    name: 'format',
    label: 'Formato',
    group: 'content',
    editor: 'text',
    kinds: DATA,
    insertable: DATA,
    hint: 'Máscara de exibição do PowerBuilder, gravada como está; não é aplicada no desenho',
    restriction: 'O laboratório não confere a máscara contra o tipo do campo',
  },
  {
    name: 'tabsequence',
    label: 'Ordem de tabulação (tabsequence)',
    group: 'behavior',
    editor: 'integer',
    kinds: DATA,
    insertable: [],
    hint: '0 fica fora da ordem de tabulação (TabSequence)',
    restriction: null,
  },
  { name: 'pen.color', label: 'Cor do traço', group: 'appearance', editor: 'integer', kinds: PEN, insertable: [], hint: COLOR_HINT, restriction: null },
  { name: 'pen.width', label: 'Espessura do traço', group: 'appearance', editor: 'integer', kinds: PEN, insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'pen.style', label: 'Estilo do traço (pen.style)', group: 'appearance', editor: 'integer', kinds: PEN, insertable: [], hint: PEN_STYLE_HINT, restriction: null },
  { name: 'brush.color', label: 'Cor do preenchimento', group: 'appearance', editor: 'integer', kinds: SHAPES, insertable: [], hint: COLOR_HINT, restriction: null },
  { name: 'brush.hatch', label: 'Preenchimento (brush.hatch)', group: 'appearance', editor: 'integer', kinds: SHAPES, insertable: [], hint: BRUSH_HATCH_HINT, restriction: null },
  { name: 'ellipseheight', label: 'Raio vertical dos cantos', group: 'appearance', editor: 'integer', kinds: ['roundrectangle'], insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'ellipsewidth', label: 'Raio horizontal dos cantos', group: 'appearance', editor: 'integer', kinds: ['roundrectangle'], insertable: [], hint: UNIT_HINT, restriction: null },
  { name: 'visible', label: 'Visível', group: 'visibility', editor: 'switch', kinds: [...TEXTUAL, ...PEN], insertable: TEXTUAL, hint: '1 visível, 0 oculto na execução', restriction: null },
]

const CATALOG_BY_NAME = new Map(CATALOG.map((entry) => [entry.name, entry]))

export function catalogEntry(name: string): CatalogEntry | undefined {
  return CATALOG_BY_NAME.get(name.toLowerCase())
}

/**
 * Pode ser acrescentado a uma instrução desta palavra-chave? Usado também pela exportação. Além do
 * catálogo, os atributos de especificação de Column gravados pelos Padrões (`column-spec.ts`); a
 * família do estilo de edição é conferida à parte pela exportação.
 */
export function isInsertable(keyword: string, name: string): boolean {
  const entry = catalogEntry(name)
  if (entry && (entry.insertable as readonly string[]).includes(keyword.toLowerCase())) return true
  return isSpecInsertable(keyword, name)
}

/** Atributos do catálogo ausentes no controle e que podem ser incluídos nele. */
export function absentFieldsOf(element: LabElement): CatalogEntry[] {
  if (element.category !== 'control' || !element.control) return []
  const present = new Set((element.attrs ?? []).map((attr) => attr.name.toLowerCase()))
  return CATALOG.filter((entry) => entry.insertable.includes(element.control!) && !present.has(entry.name))
}

/** Situação do atributo em um dos elementos de uma seleção múltipla. */
export interface BatchEntry {
  readonly element: LabElement
  /** `null` = ausente no elemento (será incluído ao aplicar). */
  readonly raw: string | null
}

export interface BatchField {
  readonly entry: CatalogEntry
  readonly entries: readonly BatchEntry[]
  /** Valor comum, já decodificado para o editor; `null` quando misto ou ausente em todos. */
  readonly common: string | null
  readonly mixed: boolean
  readonly absentCount: number
  /** Por que o campo não pode ser alterado em conjunto. */
  readonly blocked: string | null
}

export type BatchResult = { readonly fields: readonly BatchField[]; readonly reason: string | null }

/**
 * Campos que podem ser aplicados a todos os elementos selecionados, pela compatibilidade do
 * catálogo. Só controles desenhados entram; qualquer outro elemento na seleção explica o motivo.
 */
export function batchFieldsOf(elements: readonly LabElement[]): BatchResult {
  const others = elements.filter((element) => element.category !== 'control' || !element.control)
  if (others.length > 0) {
    return { fields: [], reason: 'a seleção inclui elementos que não são controles desenhados (bandas, grupos ou instruções sem representação)' }
  }
  const kinds = new Set(elements.map((element) => element.control!))
  const fields: BatchField[] = []
  for (const entry of CATALOG) {
    if (![...kinds].every((kind) => entry.kinds.includes(kind))) continue
    const entries: BatchEntry[] = elements.map((element) => {
      const attr = (element.attrs ?? []).find((candidate) => candidate.name.toLowerCase() === entry.name)
      return { element, raw: attr ? attr.raw : null }
    })
    const absent = entries.filter((item) => item.raw === null)
    if (absent.length === entries.length && entry.insertable.length === 0) continue
    let blocked: string | null = null
    if (absent.some((item) => !entry.insertable.includes(item.element.control!))) {
      blocked = `ausente em ${absent.length} ${absent.length === 1 ? 'elemento' : 'elementos'}, e não pode ser incluído nesse tipo`
    }
    const present = entries.filter((item) => item.raw !== null)
    if (!blocked && present.some((item) => !faithful(entry, item.raw!))) {
      blocked = 'algum elemento tem valor por expressão ou em forma não editável: altere-o individualmente'
    }
    const decoded = new Set(present.filter((item) => faithful(entry, item.raw!)).map((item) => decodeFor(entry, item.raw!)))
    const mixed = decoded.size > 1 || (absent.length > 0 && present.length > 0)
    fields.push({
      entry,
      entries,
      common: !mixed && decoded.size === 1 ? [...decoded][0] : null,
      mixed,
      absentCount: absent.length,
      blocked,
    })
  }
  return {
    fields,
    reason: fields.length === 0 ? 'os elementos selecionados não têm propriedades em comum no catálogo do laboratório' : null,
  }
}

function faithful(entry: CatalogEntry, raw: string): boolean {
  if (entry.editor === 'integer') return isIntegerRaw(raw)
  if (entry.editor === 'switch') return isSwitchRaw(raw)
  return isFaithfulText(raw)
}

function decodeFor(entry: CatalogEntry, raw: string): string {
  if (entry.editor === 'text') return decodeText(raw)
  return decodeInteger(raw)
}

/**
 * Valor no formato do SRD para um elemento: mantém a forma do valor atual (aspas, quebra de
 * linha); para um atributo ausente, entre aspas. Recusa o lote inteiro se algum falhar.
 */
export function encodeBatch(entry: CatalogEntry, value: string, raw: string | null): CodecResult {
  const base = raw ?? '""'
  if (entry.editor === 'integer') return encodeInteger(value, base)
  if (entry.editor === 'switch') return encodeSwitch(value === '1', base)
  return encodeText(value, base)
}
