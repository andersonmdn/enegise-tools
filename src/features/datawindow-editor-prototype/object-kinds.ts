import {
  Group,
  Image,
  Minus,
  RectangleHorizontal,
  Square,
  SquareFunction,
  TextCursorInput,
  Type,
  type LucideIcon,
} from 'lucide-react'
import type { DemoObject, ObjectKind } from './model'

/** PowerBuilder vocabulary, kept in English on purpose (doc 07, section 1). */
export const OBJECT_KINDS: Record<ObjectKind, { label: string; short: string; icon: LucideIcon }> = {
  text: { label: 'Text', short: 'Text', icon: Type },
  column: { label: 'Column', short: 'Column', icon: TextCursorInput },
  compute: { label: 'Computed Field', short: 'Compute', icon: SquareFunction },
  button: { label: 'Button', short: 'Button', icon: RectangleHorizontal },
  picture: { label: 'Picture', short: 'Picture', icon: Image },
  line: { label: 'Line', short: 'Line', icon: Minus },
  rectangle: { label: 'Rectangle', short: 'Rect', icon: Square },
  groupbox: { label: 'GroupBox', short: 'Group', icon: Group },
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/** Matches the name or the type, ignoring case and accents. An empty query matches everything. */
export function matchesQuery(object: DemoObject, query: string): boolean {
  const { label, short } = OBJECT_KINDS[object.kind]
  // A Column is also found by its edit style, such as "checkbox" or "dropdown".
  const style = object.kind === 'column' ? [object.editStyle] : []
  return [object.name, label, short, ...style].some(text => normalize(text).includes(normalize(query.trim())))
}
