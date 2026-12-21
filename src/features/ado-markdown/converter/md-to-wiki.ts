import remarkGfm from 'remark-gfm'
import remarkParse from 'remark-parse'
import remarkStringify from 'remark-stringify'
import { unified } from 'unified'
import { remarkWikiSyntax } from './remark-wiki-syntax'

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkWikiSyntax)
  .use(remarkStringify, { bullet: '-', rule: '-' })

// Azure DevOps Wiki is close to GFM: normalise the Markdown and keep ADO-only syntax intact.
export function mdToWiki(input: string): string {
  if (!input.trim()) return ''
  return String(processor.processSync(input)).trim()
}
