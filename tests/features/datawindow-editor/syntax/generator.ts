/** Gera SRD sintético e determinístico, junto com a estrutura que o parser deve encontrar. */

export interface GeneratedAttr {
  lead: string
  name: string
  separator: string
  raw: string
}

export interface GeneratedItem {
  lead: string
  keyword: string
  body:
    | { kind: 'raw'; text: string }
    | { kind: 'attrs'; open: string; attrs: GeneratedAttr[]; close: string }
}

export interface GeneratedDocument {
  source: string
  items: GeneratedItem[]
  tail: string
}

export type Random = () => number

/** mulberry32: mesma semente, mesma sequência. */
export function createRandom(seed: number): Random {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const KEYWORDS = ['text', 'column', 'compute', 'table', 'header', 'htmltable', 'Export.Pdf', 'zzz_9']
const NAMES = ['band', 'x', 'font.face', 'Background.Color', 'retrieve', 'column', 'novo_1.sub']
const BARE = ['yes', '0', '-12', 'detail', 'header.1', 'char(10)', 'decimal(2)', 'f((1),2)']
const TEXT = [
  'abc', ' ', '\t', '\r\n', '\n', '~"', '~~', '~t', '~r~n', '(', ')', '))', '=', ';', ',', "'",
  'ç', '😀', '$$HEX1$$e700$$ENDHEX$$', 'text(x=1)', 'column(', 'release 22;', '$PBExportHeader$',
  'SELECT a FROM b', '0~tif(a=1,1,0)',
]
const SPACE = [' ', '  ', '\t', '\r\n', '\n', '\r\n\t ']

export function generateDocument(seed: number): GeneratedDocument {
  const random = createRandom(seed)
  const int = (max: number) => Math.floor(random() * max)
  const pick = <T>(list: readonly T[]): T => list[int(list.length)]
  const repeat = (max: number, make: () => string) =>
    Array.from({ length: int(max + 1) }, make).join('')
  const space = () => repeat(2, () => pick(SPACE))
  const quoted = () => `"${repeat(8, () => pick(TEXT))}"`

  const nested = (depth: number): string =>
    `(${repeat(4, () => {
      const kind = int(depth > 0 ? 4 : 3)
      if (kind === 0) return quoted()
      if (kind === 1) return ` ${pick(NAMES)}=${pick(BARE)}`
      if (kind === 2) return pick([',', ' ', '\r\n'])
      return nested(depth - 1)
    })})`

  const value = () => [quoted, () => pick(BARE), () => nested(4)][int(3)]()

  const attrs = (): GeneratedAttr[] =>
    Array.from({ length: int(7) }, (_, index) => ({
      lead: index === 0 ? space() : pick(SPACE) + space(),
      name: pick(NAMES),
      separator: pick(['=', '=', ' = ', '\t=', '= ']),
      raw: value(),
    }))

  const items: GeneratedItem[] = []
  const eol = pick(['\r\n', '\n'])
  if (int(2) === 0) {
    const text = pick(['d_exemplo.srd', '', 'texto (livre) "'])
    const keyword = pick(['$PBExportHeader$', 'HA$PBExportHeader$'])
    items.push({ lead: '', keyword, body: { kind: 'raw', text } })
  }
  items.push({
    lead: items.length > 0 ? eol : '',
    keyword: 'release',
    body: { kind: 'raw', text: pick([' 22;', ' 12.5;', '  9 ;']) },
  })
  for (let count = int(8); count > 0; count--) {
    if (int(8) === 0) {
      const text = `(${pick(['1,', '"a)~"",', 'null,', 'null', 'null null'])} ${quoted()})`
      items.push({ lead: space(), keyword: 'data', body: { kind: 'raw', text } })
    } else {
      items.push({
        lead: space(),
        keyword: pick(KEYWORDS),
        body: { kind: 'attrs', open: pick(['(', ' (']), attrs: attrs(), close: `${space()})` },
      })
    }
  }

  const tail = space()
  return { source: items.map(itemText).join('') + tail, items, tail }
}

function itemText({ lead, keyword, body }: GeneratedItem): string {
  if (body.kind === 'raw') return lead + keyword + body.text
  const attrs = body.attrs.map((attr) => attr.lead + attr.name + attr.separator + attr.raw)
  return lead + keyword + body.open + attrs.join('') + body.close
}
