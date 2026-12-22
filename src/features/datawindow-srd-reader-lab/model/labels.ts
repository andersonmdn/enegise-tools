import type { DiagnosticCategory, ElementCategory, LabDocument, LabElement, ValueReading } from './types'

/** Textos da interface para o modelo de leitura, e consultas simples sobre ele. */

const CONTROL_LABELS: Record<string, string> = {
  text: 'Texto',
  column: 'Coluna',
  compute: 'Compute',
  line: 'Linha',
  rectangle: 'Retângulo',
  roundrectangle: 'Retângulo arredondado',
  ellipse: 'Elipse',
  bitmap: 'Imagem',
  button: 'Botão',
  groupbox: 'Group box',
}

export const CATEGORY_LABELS: Record<ElementCategory, string> = {
  metadata: 'Metadado de exportação',
  document: 'Opções do DataWindow',
  band: 'Banda',
  group: 'Grupo',
  table: 'Fonte de dados',
  'table-column': 'Coluna da fonte de dados',
  control: 'Controle desenhado',
  unrepresented: 'Controle sem representação visual',
  other: 'Instrução não interpretada pelo laboratório',
}

export const READING_LABELS: Record<ValueReading, string> = {
  text: 'texto',
  integer: 'inteiro',
  expression: 'expressão (não avaliada)',
  composite: 'composto (não dividido)',
  literal: 'literal',
}

export const DIAGNOSTIC_LABELS: Record<DiagnosticCategory, string> = {
  read: 'Leitura do arquivo',
  encoding: 'Codificação',
  syntax: 'Erro de sintaxe',
  'parser-limit': 'Limitação do parser',
  'visual-limit': 'Limitação da visualização',
  'lab-limit': 'Limitação do laboratório',
}

export function kindLabel(element: LabElement): string {
  if (element.control) return CONTROL_LABELS[element.control]
  if (element.category === 'table-column') return 'Coluna da tabela'
  return element.keyword
}

/** Rótulo curto para a árvore: tipo e nome, ou tipo e legenda. */
export function elementTitle(element: LabElement): string {
  const detail = element.name ?? element.caption
  return detail ? `${kindLabel(element)} ${detail}` : kindLabel(element)
}

/** Todos os elementos, inclusive as colunas de `table(...)`, por identidade. */
export function indexElements(document: LabDocument): ReadonlyMap<string, LabElement> {
  const index = new Map<string, LabElement>()
  for (const element of document.elements) {
    index.set(element.id, element)
    for (const child of element.children) index.set(child.id, child)
  }
  return index
}

/** Há limitação que afeta o que se vê, e não só as observações gerais. */
export function hasLimitations(document: LabDocument): boolean {
  return document.diagnostics.some((diagnostic) => diagnostic.severity !== 'info')
}

/**
 * Atributos que o laboratório lê para montar a árvore e o desenho deste elemento. Os demais
 * ficam só na lista de propriedades: não são "desconhecidos", apenas não usados aqui.
 */
export function usedAttributes(element: LabElement): ReadonlySet<string> {
  const used = new Set<string>(['name'])
  switch (element.category) {
    case 'document':
      used.add('units')
      break
    case 'band':
      used.add('height')
      break
    case 'group':
      for (const name of ['level', 'header.height', 'trailer.height']) used.add(name)
      break
    case 'table':
      used.add('column')
      break
    case 'table-column':
      used.add('type')
      break
    case 'unrepresented':
      for (const name of ['band', 'x', 'y', 'width', 'height']) used.add(name)
      break
    case 'control': {
      used.add('band').add('visible')
      const geometry = element.control === 'line' ? ['x1', 'y1', 'x2', 'y2'] : ['x', 'y', 'width', 'height']
      for (const name of geometry) used.add(name)
      if (element.control === 'text' || element.control === 'button' || element.control === 'groupbox') used.add('text')
      if (element.control === 'column') used.add('id')
      if (element.control === 'compute') used.add('expression')
      if (element.control === 'bitmap') used.add('filename')
      break
    }
    default:
      break
  }
  return used
}
