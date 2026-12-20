import type { Element, ElementContent, Root, RootContent } from 'hast'
import rehypeStringify from 'rehype-stringify'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import remarkRehype from 'remark-rehype'
import { unified } from 'unified'
import { SKIP, visit } from 'unist-util-visit'

// Elements whose children are only blocks: whitespace between them is layout noise.
const BLOCK_CONTAINERS = new Set(['ul', 'ol', 'li', 'blockquote', 'table', 'thead', 'tbody', 'tr'])

const br = (): Element => ({ type: 'element', tagName: 'br', properties: {}, children: [] })

function isBlank(node: RootContent): boolean {
  return node.type === 'text' && node.value.trim() === ''
}

// Soft breaks ("\n" in text) become <br>; the "\n" remark-rehype emits after a hard <br> is dropped.
function newlinesToBr(children: ElementContent[]): ElementContent[] {
  const out: ElementContent[] = []
  for (const child of children) {
    if (child.type !== 'text' || !child.value.includes('\n')) {
      out.push(child)
      continue
    }
    const afterBr = out.at(-1)?.type === 'element' && (out.at(-1) as Element).tagName === 'br'
    const value = afterBr ? child.value.replace(/^\n/, '') : child.value
    value.split('\n').forEach((part, i) => {
      if (i > 0) out.push(br())
      if (part) out.push({ type: 'text', value: part })
    })
  }
  return out
}

// Azure DevOps renders paragraphs from adjacent <p> tags, so no whitespace between blocks and <br> for line breaks.
function adoSpacing() {
  return (tree: Root) => {
    const normalize = (node: Root | Element) => {
      if (node.type === 'root' || BLOCK_CONTAINERS.has(node.tagName)) {
        node.children = node.children.filter((c) => !isBlank(c))
      } else {
        node.children = newlinesToBr(node.children as ElementContent[])
      }
    }
    normalize(tree)
    visit(tree, 'element', (node) => {
      if (node.tagName === 'pre' || node.tagName === 'code') return SKIP
      normalize(node)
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
