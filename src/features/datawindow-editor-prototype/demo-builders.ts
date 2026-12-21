import type {
  BandKind,
  ButtonObject,
  ColumnObject,
  ComputeObject,
  DemoBand,
  DemoFont,
  DemoLayer,
  GroupBoxObject,
  LineObject,
  PictureObject,
  RectangleObject,
  SectionId,
  TextObject,
} from './model'

/**
 * Shared by the demo documents. Everything in them was written by hand: no SRD file was used as a
 * source, and no name, text or value comes from a real DataWindow.
 */

export const INK = '#1c2430'
export const MUTED = '#5b6675'
export const RULE = '#8d99a8'
export const PAPER = '#ffffff'

export const REGULAR: DemoFont = { family: 'Tahoma', size: 12, bold: false }
export const BOLD: DemoFont = { ...REGULAR, bold: true }
export const SMALL: DemoFont = { ...REGULAR, size: 10 }

export const font = (size: number, bold = false): DemoFont => ({ ...REGULAR, size, bold })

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

export function line(section: SectionId, name: string, box: Box, color = RULE): LineObject {
  return { ...at(section, name, box), kind: 'line', color }
}

export function rectangle(section: SectionId, name: string, box: Box, color: string, fill: string | null): RectangleObject {
  return { ...at(section, name, box), kind: 'rectangle', color, fill }
}

export function groupbox(section: SectionId, name: string, box: Box, content: string): GroupBoxObject {
  return { ...at(section, name, box), kind: 'groupbox', text: content, font: REGULAR, color: INK }
}

export function button(
  section: SectionId,
  name: string,
  box: Box,
  content: string,
  look: Partial<ButtonObject> = {},
): ButtonObject {
  return { ...at(section, name, box), kind: 'button', text: content, font: REGULAR, ...look }
}

export function picture(section: SectionId, name: string, box: Box, fileName: string): PictureObject {
  return { ...at(section, name, box), kind: 'picture', fileName, border: 'none' }
}

const BAND_NAMES: Record<BandKind, string> = {
  header: 'Header',
  'group-header': 'Header',
  detail: 'Detail',
  'group-trailer': 'Trailer',
  summary: 'Summary',
  footer: 'Footer',
}

/** Group bands are numbered, as the painter does: `Header.1`, `Trailer.1`. */
export function band(kind: BandKind, height: number, fill = PAPER, groupBy?: string): DemoBand {
  const isGroup = kind === 'group-header' || kind === 'group-trailer'
  return {
    id: isGroup ? `${kind.replace('-', '_')}_1` : kind,
    kind,
    name: isGroup ? `${BAND_NAMES[kind]}.1` : BAND_NAMES[kind],
    height,
    fill,
    ...(groupBy ? { groupBy } : {}),
  }
}

export const LAYERS: readonly DemoLayer[] = [
  { id: 'background', name: 'Background' },
  { id: 'foreground', name: 'Foreground' },
]

const integerFormat = new Intl.NumberFormat('pt-BR')
const moneyFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const percentFormat = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export const integer = (value: number) => integerFormat.format(value)
export const money = (value: number) => moneyFormat.format(value)
export const percent = (value: number) => `${percentFormat.format(value * 100)}%`

export function sumOf<T>(items: readonly T[], amount: (item: T) => number): number {
  return items.reduce((total, item) => total + amount(item), 0)
}
