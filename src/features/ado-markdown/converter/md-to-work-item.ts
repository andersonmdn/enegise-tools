import type { Element, ElementContent, Root } from 'hast'
import rehypeStringify from 'rehype-stringify'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'
import { SKIP, visit } from 'unist-util-visit'

const BLOCKS = new Set([
  'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'hr',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'section', 'div',
])

const br = (): Element => ({ type: 'element', tagName: 'br', properties: {}, children: [] })

const isBlock = (node?: ElementContent): boolean => node?.type === 'element' && BLOCKS.has(node.tagName)
const isBr = (node?: ElementContent): boolean => node?.type === 'element' && node.tagName === 'br'

function normalizeChildren(children: ElementContent[]): ElementContent[] {
  const out: ElementContent[] = []
  children.forEach((child, i) => {
    if (child.type !== 'text') {
      out.push(child)
      return
    }
    const prev = children[i - 1]
    const next = children[i + 1]
    // Whitespace-only text next to a block or at the edge of its parent is layout noise.
    if (!child.value.trim() && (!prev || !next || isBlock(prev) || isBlock(next))) return
    // remark-rehype emits "\n" after a hard <br>; drop it so only one <br> results.
    const value = isBr(out.at(-1)) ? child.value.replace(/^\n/, '') : child.value
    value.split(/[ \t]*\n[ \t]*/).forEach((part, j) => {
      if (j > 0) out.push(br())
      if (part) out.push({ type: 'text', value: part })
    })
  })
  return out
}

// Azure DevOps renders paragraphs from adjacent <p> tags: no whitespace between blocks, <br> for line breaks.
function adoSpacing() {
  return (tree: Root) => {
    visit(tree, (node) => {
      if (node.type === 'element' && (node.tagName === 'pre' || node.tagName === 'code')) return SKIP
      if (node.type === 'root' || node.type === 'element') {
        node.children = normalizeChildren(node.children as ElementContent[]) as typeof node.children
      }
    })
  }
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype)
  .use(adoSpacing)
  .use(rehypeStringify)

export function mdToWorkItem(input: string): string {
  if (!input.trim()) return ''
  return String(processor.processSync(input))
}
