/**
 * Fictitious model for the visual prototype only.
 * It is not the SRD syntax tree nor the future domain model, and must not evolve into either.
 * Every measure is an illustrative pixel: there is no PBU and no unit conversion here.
 */
export type ObjectKind = 'text' | 'column' | 'compute' | 'line' | 'rectangle' | 'groupbox'
export type SectionId = 'header' | 'detail' | 'summary' | 'footer' | 'background' | 'foreground'
export type Align = 'left' | 'center' | 'right'
export type Border = 'none' | 'line' | 'lowered' | 'raised'
export type EditStyle = 'Edit' | 'EditMask' | 'DropDownListBox' | 'CheckBox'

export interface DemoFont {
  family: string
  size: number
  bold: boolean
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
}

export interface TextObject extends ObjectBase, TextLook {
  kind: 'text'
  text: string
}

export interface ColumnObject extends ObjectBase, TextLook {
  kind: 'column'
  format: string
  /** Wraps the text and starts at the top. */
  multiline?: boolean
  editStyle: EditStyle
}

export interface ComputeObject extends ObjectBase, TextLook {
  kind: 'compute'
  /** Shown as text, never evaluated. */
  expression: string
  format: string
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
  | LineObject
  | RectangleObject
  | GroupBoxObject

export interface DemoBand {
  id: SectionId
  name: string
  height: number
  fill: string
}

export interface DemoLayer {
  id: SectionId
  name: string
}

/** Displayed text by object name. */
export type Values = Readonly<Record<string, string>>

export interface DemoDocument {
  name: string
  style: 'Tabular' | 'Freeform'
  width: number
  bands: readonly DemoBand[]
  layers: readonly DemoLayer[]
  /** Within a section, later objects are drawn on top. */
  objects: readonly DemoObject[]
  values: Values
  rows: readonly Values[]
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
