import type { LabAttr, LabDocument, LabElement } from './types'
import { findAttr, textAttr } from './values'

/**
 * Campos da fonte de dados (etapa 6): cada `column=(...)` de `table(...)`, na ordem do arquivo,
 * com o que o SRD informa e os objetos visuais que o representam. Só leitura do modelo: nada é
 * inventado; o que falta fica `null`.
 */
export interface DataField {
  /** Identidade do elemento da coluna de `table` (`<key>:c<n>`). */
  readonly id: string
  /** Posição em `table(...)`, começando em 1: o valor de `id=` de uma Column. */
  readonly index: number
  readonly name: string | null
  /** `type=` como está, por exemplo `char(20)` ou `long`. */
  readonly type: string | null
  /** `dbname=` como está, quando existe. */
  readonly dbname: string | null
  /** Atributos da definição; `null` quando ela não pôde ser dividida. */
  readonly attrs: readonly LabAttr[] | null
  /** Column desenhadas ligadas a este campo (`id=index`), na ordem do arquivo. */
  readonly usages: readonly string[]
}

export function dataFields(document: LabDocument): DataField[] {
  const table = document.elements.find((element) => element.category === 'table')
  if (!table) return []
  const controls = document.elements.filter((element) => element.control === 'column')
  return table.children.map((column, position) => ({
    id: column.id,
    index: position + 1,
    name: column.name,
    type: column.attrs ? (findAttr(column.attrs, 'type')?.value ?? null) : null,
    dbname: column.attrs ? textAttr(column.attrs, 'dbname') : null,
    attrs: column.attrs,
    usages: controls.filter((control) => control.tableColumnId === column.id).map((control) => control.id),
  }))
}

/**
 * Tipo de dado em linguagem comum, a partir do `type=` do SRD (tipos de coluna do PowerBuilder).
 * Tipo não reconhecido volta como está; ausente, `null`. Só descreve: nada é alterado.
 */
export function fieldTypeLabel(type: string | null): string | null {
  if (type === null) return null
  const match = /^\s*([a-z]+)\s*(?:\((\d+)\))?\s*$/i.exec(type)
  if (!match) return type
  const [, base, size] = match
  switch (base.toLowerCase()) {
    case 'char':
      return size ? `Texto (até ${size} caracteres)` : 'Texto'
    case 'long':
    case 'ulong':
    case 'int':
      return 'Número inteiro'
    case 'decimal':
      return size ? `Número decimal (${size} casas)` : 'Número decimal'
    case 'number':
    case 'real':
      return 'Número'
    case 'date':
      return 'Data'
    case 'datetime':
    case 'timestamp':
      return 'Data e hora'
    case 'time':
      return 'Hora'
    default:
      return type
  }
}

/** Campo representado pela Column, quando ela aponta para um campo existente. */
export function fieldOfColumn(fields: readonly DataField[], element: LabElement): DataField | null {
  if (element.control !== 'column' || element.tableColumnId === null) return null
  return fields.find((field) => field.id === element.tableColumnId) ?? null
}
