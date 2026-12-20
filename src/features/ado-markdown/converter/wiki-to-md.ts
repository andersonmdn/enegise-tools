import type { Root } from 'mdast'
import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import remarkStringify from 'remark-stringify'
import { unified } from 'unified'
import { visit } from 'unist-util-visit'
import { remarkWikiSyntax } from './remark-wiki-syntax'

const MERMAID_OPEN_RE = /^:::[ \t]*mermaid[ \t]*$/
const MERMAID_CLOSE_RE = /^:::[ \t]*$/
const FENCE_RE = /^ {0,3}(`{3,}|~{3,})/

// `[[_TOC_]]` has no standard Markdown equivalent: keep it as an HTML comment.
function remarkTocToComment() {
  return (tree: Root): void => {
    visit(tree, 'html', (node) => {
      if (node.value === '[[_TOC_]]') node.value = '<!-- [[_TOC_]] -->'
    })
  }
}

// Line-based so the diagram source is never parsed as Markdown. Existing code fences are skipped.
function convertMermaidBlocks(input: string): string {
  const lines = input.replace(/\r\n?/g, '\n').split('\n')
  const out: string[] = []
  let fence: { char: string; length: number } | null = null

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    if (fence) {
      out.push(line)
      const m = FENCE_RE.exec(line)
      if (m && m[1][0] === fence.char && m[1].length >= fence.length && line.trim() === m[1]) fence = null
      continue
    }

    if (MERMAID_OPEN_RE.test(line)) {
      let end = -1
      for (let j = i + 1; j < lines.length; j++) {
        if (MERMAID_CLOSE_RE.test(lines[j])) {
          end = j
          break
        }
      }
      if (end !== -1) {
        out.push('```mermaid', ...lines.slice(i + 1, end), '```')
        i = end
        continue
      }
    }

    const m = FENCE_RE.exec(line)
    if (m) fence = { char: m[1][0], length: m[1].length }
    out.push(line)
  }

  return out.join('\n')
}

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkWikiSyntax)
  .use(remarkTocToComment)
  .use(remarkStringify, { bullet: '-', rule: '-' })

// Azure DevOps Wiki -> standard Markdown: mermaid blocks become fences, [[_TOC_]] becomes a comment.
export function wikiToMd(input: string): string {
  if (!input.trim()) return ''
  return String(processor.processSync(convertMermaidBlocks(input))).trim()
}
