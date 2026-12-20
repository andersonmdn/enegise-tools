import { describe, expect, it } from 'vitest'
import { mdToWorkItem } from '@/features/ado-markdown/converter/md-to-work-item'

const compact = (html: string) => html.replace(/>\s+</g, '><').trim()

describe('mdToWorkItem', () => {
  it('returns empty string for empty or whitespace input', () => {
    expect(mdToWorkItem('')).toBe('')
    expect(mdToWorkItem('   \n  ')).toBe('')
  })

  it('converts headings and paragraphs', () => {
    expect(compact(mdToWorkItem('# Title'))).toBe('<h1>Title</h1>')
    expect(compact(mdToWorkItem('## Sub'))).toBe('<h2>Sub</h2>')
    expect(compact(mdToWorkItem('Hello world'))).toBe('<p>Hello world</p>')
  })

  it('separates paragraphs with adjacent <p> and no whitespace or <br>', () => {
    expect(mdToWorkItem('Para one.\n\nPara two.')).toBe('<p>Para one.</p><p>Para two.</p>')
  })

  it('turns a soft break into <br>', () => {
    expect(mdToWorkItem('Line one\nLine two')).toBe('<p>Line one<br>Line two</p>')
    expect(mdToWorkItem('**a\nb**')).toBe('<p><strong>a<br>b</strong></p>')
  })

  it('turns a hard break into exactly one <br>', () => {
    expect(mdToWorkItem('Line one  \nLine two')).toBe('<p>Line one<br>Line two</p>')
    expect(mdToWorkItem('Line one\\\nLine two')).toBe('<p>Line one<br>Line two</p>')
  })

  it('converts bold and italic and preserves inline whitespace', () => {
    expect(mdToWorkItem('**bold**')).toBe('<p><strong>bold</strong></p>')
    expect(mdToWorkItem('*it*')).toBe('<p><em>it</em></p>')
    expect(mdToWorkItem('**a** *b*')).toBe('<p><strong>a</strong> <em>b</em></p>')
  })

  it('converts lists without whitespace between tags', () => {
    expect(mdToWorkItem('- a\n- b')).toBe('<ul><li>a</li><li>b</li></ul>')
    expect(mdToWorkItem('1. a\n2. b')).toBe('<ol><li>a</li><li>b</li></ol>')
    expect(mdToWorkItem('- a\n  - b\n- c')).toBe('<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>')
  })

  it('converts links, inline code and blockquotes', () => {
    expect(mdToWorkItem('[click here](https://example.com)')).toBe(
      '<p><a href="https://example.com">click here</a></p>',
    )
    expect(mdToWorkItem('`x`')).toBe('<p><code>x</code></p>')
    expect(mdToWorkItem('> quote')).toBe('<blockquote><p>quote</p></blockquote>')
  })

  it('keeps fenced code untouched', () => {
    const html = mdToWorkItem('```ts\nconst x = 1\n\nconst y = 2\n```')
    expect(html).toContain('language-ts')
    expect(html).toContain('const x = 1\n\nconst y = 2')
    expect(html).not.toContain('<br>')
  })

  it('converts GFM tables', () => {
    const html = mdToWorkItem('| a | b |\n|---|---|\n| 1 | 2 |')
    expect(html).toContain('<table>')
    expect(html).toContain('<th>')
    expect(html).toContain('<td>')
    expect(html).not.toMatch(/>\s+</)
  })
})
