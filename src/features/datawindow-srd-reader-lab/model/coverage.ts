import type { LabDocument, LabElement } from './types'

/**
 * Cobertura visual por tipo de elemento, separada da capacidade de edição. É uma classificação
 * declarada, revisada à mão a cada entrega, e não um percentual: nada aqui foi medido contra o
 * PowerBuilder. Toda representação depende da relação PBU/pixel (V-03) e das cores do sistema
 * (V-04), ainda não validadas; por isso nenhum tipo é declarado com suporte completo.
 */

export type VisualSupport =
  /** Desenhado com todos os atributos visuais conhecidos, validado no PowerBuilder. */
  | 'full'
  /** Desenhado a partir dos atributos, com limitações conhecidas. */
  | 'limited'
  /** Só uma indicação: posição, tamanho e identificação, sem o conteúdo real. */
  | 'partial'
  /** Reconhecido, com caixa de aviso no lugar do desenho. */
  | 'none'
  /** Reconhecido pelo parser, sem interpretação pelo laboratório (não visual ou não tratado). */
  | 'not-interpreted'

export type EditSupport = 'experimental' | 'read-only'

export interface CoverageEntry {
  readonly keyword: string
  readonly label: string
  readonly visual: VisualSupport
  readonly edit: EditSupport
  /** O que falta, em linguagem simples. */
  readonly limits: string
}

const COMMON = 'Medidas pelo perfil de referência (V-03 pendente)'

export const COVERAGE: readonly CoverageEntry[] = [
  { keyword: 'text', label: 'Texto', visual: 'limited', edit: 'experimental', limits: `${COMMON}; a fonte do navegador pode ter métricas diferentes das do Windows.` },
  { keyword: 'column', label: 'Coluna', visual: 'partial', edit: 'experimental', limits: 'Mostra o nome do campo, como o Painter; não há dados. O estilo de edição declarado aparece de forma estática: seta de lista (DropDownListBox e DropDownDataWindow com useasborder), caixa de seleção com o texto e botões de opção com as legendas de values. Nada é executado.' },
  { keyword: 'compute', label: 'Campo calculado', visual: 'partial', edit: 'experimental', limits: 'Mostra a expressão, que nunca é calculada.' },
  { keyword: 'line', label: 'Linha', visual: 'limited', edit: 'experimental', limits: `${COMMON}; espessura convertida por hipótese.` },
  { keyword: 'rectangle', label: 'Retângulo', visual: 'limited', edit: 'experimental', limits: `${COMMON}; hachuras aproximadas.` },
  { keyword: 'roundrectangle', label: 'Retângulo arredondado', visual: 'limited', edit: 'experimental', limits: `${COMMON}; curva dos cantos aproximada.` },
  { keyword: 'ellipse', label: 'Elipse', visual: 'limited', edit: 'experimental', limits: COMMON },
  { keyword: 'button', label: 'Botão', visual: 'limited', edit: 'experimental', limits: 'Aparência do Windows aproximada; ícones não são carregados.' },
  { keyword: 'groupbox', label: 'Moldura de grupo', visual: 'limited', edit: 'experimental', limits: 'Borda 2 (caixa) desenhada como no Painter; outras bordas com moldura aproximada.' },
  { keyword: 'bitmap', label: 'Imagem', visual: 'partial', edit: 'experimental', limits: 'A imagem nunca é carregada (segurança): aparece uma caixa com o nome.' },
  { keyword: 'report', label: 'Relatório aninhado', visual: 'none', edit: 'read-only', limits: 'Aparece como caixa de aviso com o tamanho declarado.' },
  { keyword: 'graph', label: 'Gráfico', visual: 'none', edit: 'read-only', limits: 'Aparece como caixa de aviso com o tamanho declarado.' },
  { keyword: 'ole', label: 'Objeto OLE', visual: 'none', edit: 'read-only', limits: 'Aparece como caixa de aviso com o tamanho declarado.' },
]

const BY_KEYWORD = new Map(COVERAGE.map((entry) => [entry.keyword, entry]))

export const VISUAL_LABEL: Record<VisualSupport, string> = {
  full: 'Suporte completo',
  limited: 'Representado com limitações',
  partial: 'Representação parcial',
  none: 'Não representado',
  'not-interpreted': 'Não interpretado',
}

export const EDIT_LABEL: Record<EditSupport, string> = { experimental: 'Edição experimental', 'read-only': 'Somente leitura' }

/** Cobertura de um elemento desenhável (controle ou tipo sem representação). */
export function coverageOf(element: LabElement): CoverageEntry | null {
  if (element.category !== 'control' && element.category !== 'unrepresented') return null
  const known = BY_KEYWORD.get(element.keyword.toLowerCase())
  if (known) return known
  return { keyword: element.keyword, label: element.keyword, visual: 'none', edit: 'read-only', limits: 'Tipo sem representação gráfica: aparece como caixa de aviso.' }
}

export interface CoverageLine {
  readonly entry: CoverageEntry
  readonly count: number
  /** Quantos estão sem posição literal e por isso fora do desenho. */
  readonly notDrawn: number
}

export interface DocumentCoverage {
  readonly lines: readonly CoverageLine[]
  /** Instruções reconhecidas pelo parser que o laboratório não interpreta (ex.: `sparse`, `htmltable`). */
  readonly notInterpreted: readonly string[]
  /** Há algo com representação parcial ou ausente. */
  readonly hasLimits: boolean
}

/** Resumo do documento aberto, na ordem da tabela de cobertura. */
export function documentCoverage(document: LabDocument): DocumentCoverage {
  const counts = new Map<string, { entry: CoverageEntry; count: number; notDrawn: number }>()
  const notInterpreted = new Set<string>()
  for (const element of document.elements) {
    if (element.category === 'other') {
      notInterpreted.add(element.keyword)
      continue
    }
    const entry = coverageOf(element)
    if (!entry) continue
    const current = counts.get(entry.keyword) ?? { entry, count: 0, notDrawn: 0 }
    current.count++
    if (element.geometry === null) current.notDrawn++
    counts.set(entry.keyword, current)
  }
  const order = (keyword: string) => {
    const index = COVERAGE.findIndex((entry) => entry.keyword === keyword)
    return index < 0 ? COVERAGE.length : index
  }
  const lines = [...counts.values()].sort((a, b) => order(a.entry.keyword) - order(b.entry.keyword))
  return {
    lines,
    notInterpreted: [...notInterpreted].sort(),
    hasLimits: lines.some((line) => line.entry.visual === 'partial' || line.entry.visual === 'none' || line.notDrawn > 0),
  }
}
