import type { SrdItem, SrdTree } from './types'

/** Devolve o texto da árvore, sem formatar nem corrigir: `print(parse(texto)) === texto`. */
export function print(tree: SrdTree): string {
  return tree.items.map(printItem).join('') + tree.tail
}

function printItem({ lead, keyword, body }: SrdItem): string {
  if (body.kind === 'raw') return lead + keyword + body.text
  const attrs = body.attrs.map((attr) => attr.lead + attr.name + attr.separator + attr.raw)
  return lead + keyword + body.open + attrs.join('') + body.close
}
