import type { ColumnObject, ComputeObject, DemoFont, SectionId, TextObject } from './model'

/** Shared by the demo documents. Everything in them was written by hand: no SRD file was used as a source. */

export const INK = '#1c2430'
export const MUTED = '#5b6675'
export const RULE = '#8d99a8'

export const REGULAR: DemoFont = { family: 'Tahoma', size: 12, bold: false }
export const BOLD: DemoFont = { ...REGULAR, bold: true }

export type Box = [x: number, y: number, width: number, height: number]

export function at(section: SectionId, name: string, [x, y, width, height]: Box) {
  return { section, name, x, y, width, height }
}

const LOOK = { font: REGULAR, color: INK, fill: null, align: 'left', border: 'none' } as const

export function text(
  section: SectionId,
  name: string,
  box: Box,
  content: string,
  look: Partial<TextObject> = {},
): TextObject {
  return { ...at(section, name, box), ...LOOK, kind: 'text', text: content, ...look }
}

export function column(
  section: SectionId,
  name: string,
  box: Box,
  look: Partial<ColumnObject> = {},
): ColumnObject {
  return {
    ...at(section, name, box),
    ...LOOK,
    kind: 'column',
    fill: '#ffffff',
    border: 'lowered',
    format: '[general]',
    editStyle: 'Edit',
    ...look,
  }
}

export function compute(
  section: SectionId,
  name: string,
  box: Box,
  expression: string,
  look: Partial<ComputeObject> = {},
): ComputeObject {
  return { ...at(section, name, box), ...LOOK, kind: 'compute', format: '[general]', expression, ...look }
}

const integerFormat = new Intl.NumberFormat('pt-BR')
const moneyFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const integer = (value: number) => integerFormat.format(value)
export const money = (value: number) => moneyFormat.format(value)

export function sumOf<T>(items: readonly T[], amount: (item: T) => number): number {
  return items.reduce((total, item) => total + amount(item), 0)
}
