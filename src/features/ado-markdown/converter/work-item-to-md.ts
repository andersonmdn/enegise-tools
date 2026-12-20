import type { Nodes, Root, RootContent } from 'mdast'
import rehypeParse from 'rehype-parse'
import rehypeRemark from 'rehype-remark'
import remarkGfm from 'remark-gfm'
import remarkStringify from 'remark-stringify'
import { unified } from 'unified'

const isBlank = (node: RootContent): boolean =>
  node.type === 'break' || (node.type === 'text' && !node.value.replace(/[\s\u00a0]+/g, ''))

const isEmptyParagraph = (node: RootContent): boolean =>
  node.type === 'paragraph' && node.children.every(isBlank)

// Azure DevOps writes an empty line as <div><br></div> (or <div>&nbsp;</div>); drop those paragraphs.
function dropEmptyParagraphs(node: Nodes): void {
  if (!('children' in node)) return
  const children = node.children as RootContent[]
  node.children = children.filter((child) => !isEmptyParagraph(child)) as typeof node.children
  for (const child of node.children) dropEmptyParagraphs(child as Nodes)
}

function remarkDropEmptyParagraphs() {
  return (tree: Root) => dropEmptyParagraphs(tree)
}

const processor = unified()
  .use(rehypeParse, { fragment: true })
  .use(rehypeRemark)
  .use(remarkDropEmptyParagraphs)
  .use(remarkGfm)
  .use(remarkStringify, { bullet: '-', rule: '-' })

export function workItemToMd(input: string): string {
  if (!input.trim()) return ''
  return String(processor.processSync(input)).trim()
}
