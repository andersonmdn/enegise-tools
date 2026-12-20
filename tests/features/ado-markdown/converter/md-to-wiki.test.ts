import { describe, expect, it } from 'vitest'
import { mdToWiki } from '@/features/ado-markdown/converter/md-to-wiki'

describe('mdToWiki', () => {
  it('returns empty string for empty or whitespace input', () => {
    expect(mdToWiki('')).toBe('')
    expect(mdToWiki('   \n  ')).toBe('')
  })

  it('preserves headings, paragraphs and inline formatting', () => {
    expect(mdToWiki('# Title')).toBe('# Title')
    expect(mdToWiki('Hello world')).toBe('Hello world')
    expect(mdToWiki('**bold**')).toBe('**bold**')
    expect(mdToWiki('*italic*')).toBe('*italic*')
  })

  it('normalises bullets and keeps ordered and nested lists', () => {
    expect(mdToWiki('* Item 1\n* Item 2')).toBe('- Item 1\n- Item 2')
    expect(mdToWiki('1. a\n2. b')).toBe('1. a\n2. b')
    expect(mdToWiki('- a\n  - b')).toBe('- a\n  - b')
  })

  it('preserves links and blockquotes', () => {
    expect(mdToWiki('[text](https://example.com)')).toBe('[text](https://example.com)')
    expect(mdToWiki('> quoted')).toBe('> quoted')
  })

  it('preserves fenced code including consecutive blank lines', () => {
    const code = '```ts\nconst a = 1\n\n\nconst b = 2\n```'
    expect(mdToWiki(code)).toBe(code)
  })

  it('preserves tables and task lists', () => {
    const out = mdToWiki('| A | B |\n| - | - |\n| 1 | 2 |')
    expect(out).toContain('| A | B |')
    expect(out).toContain('| 1 | 2 |')
    expect(mdToWiki('- [ ] a\n- [x] b')).toBe('- [ ] a\n- [x] b')
  })

  it('collapses extra blank lines between paragraphs', () => {
    expect(mdToWiki('Para one.\n\n\n\nPara two.')).toBe('Para one.\n\nPara two.')
  })

  it.each(['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION'])('keeps the %s alert unchanged', (kind) => {
    const src = `> [!${kind}]\n> body line`
    expect(mdToWiki(src)).toBe(src)
  })

  it('keeps [[_TOC_]] unchanged', () => {
    expect(mdToWiki('[[_TOC_]]')).toBe('[[_TOC_]]')
    expect(mdToWiki('[[_TOC_]]\n\n# Title')).toBe('[[_TOC_]]\n\n# Title')
  })

  it('leaves [[_TOC_]] inside code untouched', () => {
    expect(mdToWiki('`[[_TOC_]]`')).toBe('`[[_TOC_]]`')
    expect(mdToWiki('```\n[[_TOC_]]\n```')).toBe('```\n[[_TOC_]]\n```')
  })

  it('leaves mermaid fences unchanged', () => {
    const src = '```mermaid\ngraph TD\n  A --> B\n```'
    expect(mdToWiki(src)).toBe(src)
  })
})
