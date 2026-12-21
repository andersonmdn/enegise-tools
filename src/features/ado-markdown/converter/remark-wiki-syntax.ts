import type { Html, Parent, PhrasingContent, Root, RootContent } from 'mdast'
import { visit } from 'unist-util-visit'

const ALERT_RE = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/

const html = (value: string): Html => ({ type: 'html', value })

// `[[_TOC_]]` parses as text "...[[", emphasis("TOC"), text "]]...". Merge into one verbatim html node.
function protectToc(children: RootContent[] | PhrasingContent[]): void {
  const list = children as PhrasingContent[]
  for (let i = 1; i < list.length - 1; i++) {
    const [prev, mid, next] = [list[i - 1], list[i], list[i + 1]]
    if (
      prev.type === 'text' && prev.value.endsWith('[[') &&
      mid.type === 'emphasis' && mid.children.length === 1 &&
      mid.children[0].type === 'text' && mid.children[0].value === 'TOC' &&
      next.type === 'text' && next.value.startsWith(']]')
    ) {
      const nodes: PhrasingContent[] = []
      const before = prev.value.slice(0, -2)
      const after = next.value.slice(2)
      if (before) nodes.push({ type: 'text', value: before })
      nodes.push(html('[[_TOC_]]'))
      if (after) nodes.push({ type: 'text', value: after })
      list.splice(i - 1, 3, ...nodes)
      i = i - 1 + nodes.length - 1
    }
  }
}

// Keeps Azure DevOps Wiki syntax ([[_TOC_]], > [!NOTE] alerts) from being escaped by remark-stringify.
export function remarkWikiSyntax() {
  return (tree: Root): void => {
    visit(tree, (node) => {
      if ('children' in node) protectToc((node as Parent).children as PhrasingContent[])
      if (node.type !== 'blockquote') return
      const para = node.children[0]
      const first = para?.type === 'paragraph' ? para.children[0] : undefined
      if (first?.type !== 'text') return
      const match = ALERT_RE.exec(first.value)
      if (!match || para.type !== 'paragraph') return
      const rest = first.value.slice(match[0].length)
      para.children.splice(0, 1, html(match[0]), ...(rest ? [{ type: 'text' as const, value: rest }] : []))
    })
  }
}
