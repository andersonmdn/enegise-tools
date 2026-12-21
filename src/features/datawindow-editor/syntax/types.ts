/**
 * Árvore fiel ao texto SRD: todo caractere do original está em exatamente um campo,
 * e concatenar os campos na ordem devolve o original.
 */
export interface SrdTree {
  /** Na ordem do arquivo. */
  readonly items: readonly SrdItem[]
  /** Espaços e quebras depois da última instrução. */
  readonly tail: string
}

export interface SrdItem {
  /** Identidade só em memória; nunca é impressa. */
  readonly key: string
  /** Espaços e quebras antes da instrução. */
  readonly lead: string
  /** Como no texto: 'text', 'table', 'release', '$PBExportHeader$', 'HA$PBExportHeader$'... */
  readonly keyword: string
  readonly body: SrdBody
}

export type SrdBody =
  /** Conteúdo não dividido: release, linhas $PBExport...$ e valores posicionais, como `(1,"a")` e `(null null)`. */
  | { readonly kind: 'raw'; readonly text: string }
  | {
      readonly kind: 'attrs'
      readonly open: string
      readonly attrs: readonly SrdAttr[]
      readonly close: string
    }

export interface SrdAttr {
  /** Espaços e quebras antes do nome. */
  readonly lead: string
  readonly name: string
  /** '=' com os espaços em volta. */
  readonly separator: string
  /** Valor como está no texto, com aspas, escapes e parênteses. */
  readonly raw: string
}
