/**
 * Fictitious model for the visual prototype only.
 * It is not the SRD syntax tree nor the future domain model, and must not evolve into either.
 * Every measure is an illustrative pixel: there is no PBU and no unit conversion here.
 */
export type ObjectKind =
  | 'text'
  | 'column'
  | 'compute'
  | 'button'
  | 'picture'
  | 'line'
  | 'rectangle'
  | 'groupbox'
/** A band id or a layer id. Group bands get ids of their own, such as `group_header_1`. */
export type SectionId = string
export type LayerId = 'background' | 'foreground'
export type BandKind = 'header' | 'group-header' | 'detail' | 'group-trailer' | 'summary' | 'footer'
export type Align = 'left' | 'center' | 'right'
export type Border = 'none' | 'line' | 'lowered' | 'raised'
export type EditStyle =
  | 'Edit'
  | 'EditMask'
  | 'DropDownListBox'
  | 'DropDownDataWindow'
  | 'CheckBox'
  | 'RadioButtons'
export type PresentationStyle = 'Tabular' | 'Freeform' | 'Group'

export interface DemoFont {
  family: string
  size: number
  bold: boolean
  italic?: boolean
}

interface ObjectBase {
  name: string
  section: SectionId
  x: number
  y: number
  width: number
  height: number
}

interface TextLook {
  font: DemoFont
  color: string
  /** `null` is transparent. */
  fill: string | null
  align: Align
  border: Border
  /** Wraps the text and starts at the top. */
  multiline?: boolean
}

export interface TextObject extends ObjectBase, TextLook {
  kind: 'text'
  text: string
}

export interface ColumnObject extends ObjectBase, TextLook {
  kind: 'column'
  format: string
  editStyle: EditStyle
  /** Labels of a RadioButtons or a drop-down list. Fictitious, never loaded from anywhere. */
  options?: readonly string[]
  /** Text beside a CheckBox. */
  checkboxText?: string
}

export interface ComputeObject extends ObjectBase, TextLook {
  kind: 'compute'
  /** Shown as text, never evaluated. */
  expression: string
  format: string
}

export interface ButtonObject extends ObjectBase {
  kind: 'button'
  text: string
  font: DemoFont
  /** Drawn as the default button of the form. It still does nothing when clicked. */
  isDefault?: boolean
}

export interface PictureObject extends ObjectBase {
  kind: 'picture'
  /** Illustrative name only: no image is loaded, the canvas draws a placeholder. */
  fileName: string
  border: Border
}

export interface LineObject extends ObjectBase {
  kind: 'line'
  color: string
}

export interface RectangleObject extends ObjectBase {
  kind: 'rectangle'
  color: string
  fill: string | null
}

export interface GroupBoxObject extends ObjectBase {
  kind: 'groupbox'
  text: string
  font: DemoFont
  color: string
}

export type DemoObject =
  | TextObject
  | ColumnObject
  | ComputeObject
  | ButtonObject
  | PictureObject
  | LineObject
  | RectangleObject
  | GroupBoxObject

export interface DemoBand {
  id: SectionId
  kind: BandKind
  name: string
  height: number
  fill: string
  /** Group bands only: the fictitious column that breaks the groups. */
  groupBy?: string
}

export interface DemoLayer {
  id: LayerId
  name: string
}

/** Displayed text by object name. */
export type Values = Readonly<Record<string, string>>

/** One break of a Group document: the values of its group bands and its detail rows. */
export interface DemoGroup {
  values: Values
  rows: readonly Values[]
}

export interface DemoDocument {
  name: string
  /** Demonstrative title of the scenario, shown in the catalog. */
  title: string
  style: PresentationStyle
  /** What the scenario is meant to show, in a few words each. */
  features: readonly string[]
  width: number
  bands: readonly DemoBand[]
  layers: readonly DemoLayer[]
  /** Within a section, later objects are drawn on top. */
  objects: readonly DemoObject[]
  /** Values of the bands that are printed once: header, summary, footer and layers. */
  values: Values
  /** Every detail row, in order. In a Group document, the rows of all groups together. */
  rows: readonly Values[]
  groups?: readonly DemoGroup[]
}

export type Selected =
  | { type: 'object'; object: DemoObject }
  | { type: 'band'; band: DemoBand }
  | { type: 'layer'; layer: DemoLayer }

/** Object names and section ids share one namespace in the demo document. */
export function findSelected(doc: DemoDocument, id: string | null): Selected | null {
  const object = doc.objects.find(o => o.name === id)
  if (object) return { type: 'object', object }
  const band = doc.bands.find(b => b.id === id)
  if (band) return { type: 'band', band }
  const layer = doc.layers.find(l => l.id === id)
  return layer ? { type: 'layer', layer } : null
}

export function objectsIn(doc: DemoDocument, section: SectionId): DemoObject[] {
  return doc.objects.filter(o => o.section === section)
}

export function contentHeight(bands: readonly DemoBand[]): number {
  return bands.reduce((total, band) => total + band.height, 0)
}

/** What the Layout shows: one value for each object, taken from the first group and the first row. */
export function designValues(doc: DemoDocument): Values {
  return { ...doc.values, ...doc.groups?.[0]?.values, ...doc.rows[0] }
}

export interface PreviewBlock {
  band: DemoBand
  values: Values
}

/**
 * The bands as a reader would see them: the detail once per row and, in a Group document,
 * the group header, its rows and the group trailer once per group.
 */
export function previewBlocks(doc: DemoDocument): PreviewBlock[] {
  const once = (band: DemoBand): PreviewBlock => ({ band, values: doc.values })
  const first = doc.bands.findIndex(band => band.kind === 'group-header')
  const last = doc.bands.map(band => band.kind).lastIndexOf('group-trailer')

  if (!doc.groups || first < 0 || last < first) {
    return doc.bands.flatMap(band =>
      band.kind === 'detail' ? doc.rows.map(values => ({ band, values })) : [once(band)],
    )
  }

  const grouped = doc.groups.flatMap(group =>
    doc.bands.slice(first, last + 1).flatMap(band => {
      const values = { ...doc.values, ...group.values }
      return band.kind === 'detail'
        ? group.rows.map(row => ({ band, values: { ...values, ...row } }))
        : [{ band, values }]
    }),
  )
  return [...doc.bands.slice(0, first).map(once), ...grouped, ...doc.bands.slice(last + 1).map(once)]
}

const ZOOM_LEVELS = [0.25, 0.5, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]
export const MIN_ZOOM = 0.25
export const MAX_ZOOM = 2
/** Below this, 12px text becomes too small to read. */
export const READABLE_ZOOM = 0.75
/** Largest zoom chosen automatically. */
export const COMFORTABLE_ZOOM = 1.25

export function stepZoom(current: number, direction: 1 | -1): number {
  const next =
    direction === 1
      ? ZOOM_LEVELS.find(level => level > current + 0.005)
      : [...ZOOM_LEVELS].reverse().find(level => level < current - 0.005)
  return next ?? current
}

/** Whole percentages, rounded down so the paper never overflows by a fraction. */
export function fitZoom(available: number, width: number): number {
  if (available <= 0) return 1
  const zoom = Math.floor((available / width) * 100) / 100
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
}
