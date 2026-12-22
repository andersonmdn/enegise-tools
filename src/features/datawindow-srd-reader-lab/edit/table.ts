import { parse, type SrdItem, type SrdTree } from '@/features/datawindow-editor/syntax'
import { decodeInteger, isIntegerRaw } from './codecs'

/** Campos de `table(...)` e ligação das Columns, compartilhados por estrutura e referências. */

function attrRaw(item: SrdItem, name: string): string | null {
  if (item.body.kind !== 'attrs') return null
  const lower = name.toLowerCase()
  return item.body.attrs.find((attr) => attr.name.toLowerCase() === lower)?.raw ?? null
}

function unquote(raw: string | null): string | null {
  if (raw === null) return null
  return raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2 ? raw.slice(1, -1) : raw
}

/** Definições de coluna de `table(...)`, na ordem do arquivo, divididas pelo próprio parser. */
export function tableColumnsOf(tree: SrdTree): { readonly name: string | null }[] {
  const table = tree.items.find((item) => item.keyword.toLowerCase() === 'table')
  if (!table || table.body.kind !== 'attrs') return []
  return table.body.attrs
    .filter((attr) => attr.name.toLowerCase() === 'column')
    .map((attr) => {
      try {
        const parsed = parse(`column${attr.raw}`)
        const item = parsed.items.length === 1 && parsed.tail === '' ? parsed.items[0] : null
        return { name: item && item.lead === '' ? unquote(attrRaw(item, 'name')) : null }
      } catch {
        return { name: null }
      }
    })
}

/** Valor inteiro de `id=` de uma Column; `null` quando falta ou não é inteiro literal. */
export function columnIdOf(item: SrdItem): number | null {
  const raw = attrRaw(item, 'id')
  return raw !== null && isIntegerRaw(raw) ? Number.parseInt(decodeInteger(raw), 10) : null
}
