import type { LineIndex } from './source'

/**
 * Modelo de leitura do laboratório. É uma leitura da árvore sintática para a tela: não é a
 * árvore, não é o futuro `domain` do editor e não deve ser promovido a ele.
 *
 * Todo `SrdItem` vira exatamente um `LabElement`, com a mesma identidade (`key`) e todos os
 * atributos. O que o laboratório não entende continua no modelo, marcado como tal.
 */

/** Como o valor de um atributo foi lido. Só descreve; nenhum valor é avaliado. */
export type ValueReading =
  /** Entre aspas, sem `~t`: o texto entre as aspas, com `~"` e `~~` resolvidos. */
  | 'text'
  /** Inteiro literal, com ou sem aspas. */
  | 'integer'
  /** Entre aspas com `~t`: valor padrão seguido de expressão do PowerBuilder, não avaliada. */
  | 'expression'
  /** Entre parênteses: lista ou estrutura, mostrada como está. */
  | 'composite'
  /** Sem aspas e não numérico, como `yes` ou `detail`. */
  | 'literal'

/**
 * Trecho exato do texto decodificado (sem BOM). `start` e `end` são deslocamentos em unidades
 * UTF-16, com `end` exclusivo; linhas e colunas começam em 1, e a posição final é a do último
 * caractere do trecho. Só existe quando derivado da árvore fiel (ver `source.ts`); nunca estimado.
 */
export interface SourceSpan {
  readonly start: number
  readonly end: number
  readonly line: number
  readonly column: number
  readonly endLine: number
  readonly endColumn: number
}

export interface LabAttr {
  readonly name: string
  /** Como no arquivo, com aspas, escapes e parênteses. */
  readonly raw: string
  readonly reading: ValueReading
  /** Valor para exibição; igual a `raw` quando não há o que resolver. */
  readonly value: string
  /** `nome=valor` no arquivo; `null` quando as posições não estão disponíveis. */
  readonly span: SourceSpan | null
}

export type ControlKind =
  | 'text'
  | 'column'
  | 'compute'
  | 'line'
  | 'rectangle'
  | 'roundrectangle'
  | 'ellipse'
  | 'bitmap'
  | 'button'
  | 'groupbox'

export type Geometry =
  | { readonly kind: 'box'; readonly x: number; readonly y: number; readonly width: number; readonly height: number }
  | { readonly kind: 'line'; readonly x1: number; readonly y1: number; readonly x2: number; readonly y2: number }

export type ElementCategory =
  /** `$PBExportHeader$`, `$PBExportComments$`, `release`. */
  | 'metadata'
  /** `datawindow(...)`. */
  | 'document'
  /** `header`, `detail`, `summary`, `footer`, `header.N`, `trailer.N`. */
  | 'band'
  /** `group(...)`. */
  | 'group'
  /** `table(...)`. */
  | 'table'
  /** Um `column=(...)` dentro de `table(...)`. */
  | 'table-column'
  /** Controle desenhado pelo laboratório. */
  | 'control'
  /** Tem banda, mas o tipo não é desenhado pelo laboratório (report, graph, ole...). */
  | 'unrepresented'
  /** Reconhecido pelo parser e não interpretado pelo laboratório (data, sparse, htmltable...). */
  | 'other'

export interface LabElement {
  /** `SrdItem.key`, ou `<key>:c<n>` para colunas de `table`. */
  readonly id: string
  readonly keyword: string
  readonly category: ElementCategory
  /** Atributo `name`, quando existe. */
  readonly name: string | null
  /** Linha do arquivo (texto decodificado) onde a instrução começa. */
  readonly line: number
  /**
   * Instrução no arquivo, da palavra-chave ao fecha-parênteses (para colunas de `table`, o
   * `column=(...)`). `null` quando as posições não estão disponíveis.
   */
  readonly span: SourceSpan | null
  /** `null` para conteúdo bruto (release, linhas $PBExport...$, valores posicionais). */
  readonly attrs: readonly LabAttr[] | null
  /** Conteúdo bruto, quando a instrução não tem atributos `nome=valor`. */
  readonly rawText: string | null
  /** Controle: tipo desenhado. */
  readonly control: ControlKind | null
  /** Valor do atributo `band`, como está. */
  readonly band: string | null
  /** Só com inteiros literais. `null` quando falta ou não é interpretável. */
  readonly geometry: Geometry | null
  /** Por que não há desenho, quando deveria haver. */
  readonly notDrawnReason: string | null
  /** Texto curto para a árvore e o desenho; nunca inventado. */
  readonly caption: string | null
  /** Column: coluna de `table(...)` indicada por `id=N`, quando existe. */
  readonly tableColumnId: string | null
  /** Colunas de `table(...)`. */
  readonly children: readonly LabElement[]
}

export interface LabBand {
  /** Nome usado em `band=`, como `detail` ou `header.1`. */
  readonly id: string
  readonly label: string
  /** Elemento de origem: a instrução da banda ou o `group(...)`. */
  readonly sourceId: string | null
  /** `null` quando o SRD não informa ou não é inteiro literal. */
  readonly height: number | null
  /** Controles desta banda, na ordem do arquivo. */
  readonly elementIds: readonly string[]
}

export type DiagnosticCategory =
  | 'read'
  | 'encoding'
  | 'syntax'
  | 'parser-limit'
  | 'visual-limit'
  | 'lab-limit'

export interface LabDiagnostic {
  /** Estável dentro do documento: `d<n>`, na ordem em que o adaptador os produz. */
  readonly id: string
  readonly category: DiagnosticCategory
  readonly severity: 'error' | 'warning' | 'info'
  /**
   * Escrita pelo laboratório. Cita nomes de instruções e atributos e, no máximo, o nome de uma
   * banda; nunca textos, expressões ou SQL. Fica só na tela.
   */
  readonly message: string
  readonly elementId: string | null
  readonly line: number | null
}

export interface LabDocument {
  readonly elements: readonly LabElement[]
  readonly bands: readonly LabBand[]
  /** Valor de `datawindow(units=...)`, como está; a conversão para a tela fica em `rendering/units.ts`. */
  readonly units: string | null
  /** Maior extensão horizontal dos controles desenhados. Não vem do SRD. */
  readonly contentWidth: number
  readonly diagnostics: readonly LabDiagnostic[]
  /** Origem: texto decodificado e índice de linhas, ou o motivo de não haver posições. */
  readonly source: LabSource
}

export type LabSource =
  | { readonly status: 'exact'; readonly index: LineIndex }
  | { readonly status: 'unavailable'; readonly reason: string }
