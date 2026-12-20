import { describe, expect, it } from 'vitest'
import { mdToWorkItem } from '@/features/ado-markdown/converter/md-to-work-item'
import { workItemToMd } from '@/features/ado-markdown/converter/work-item-to-md'

describe('workItemToMd', () => {
  it('returns empty string for empty or whitespace input', () => {
    expect(workItemToMd('')).toBe('')
    expect(workItemToMd('   ')).toBe('')
  })

  it('converts headings and paragraphs', () => {
    expect(workItemToMd('<h1>Title</h1>')).toBe('# Title')
    expect(workItemToMd('<h2>Sub</h2>')).toBe('## Sub')
    expect(workItemToMd('<p>Hello world</p>')).toBe('Hello world')
  })

  it('separates paragraphs with exactly one blank line', () => {
    expect(workItemToMd('<p>Para one.</p><p>Para two.</p>')).toBe('Para one.\n\nPara two.')
    expect(workItemToMd('<p>Para one.</p>\n\n<p>Para two.</p>')).toBe('Para one.\n\nPara two.')
  })

  it('converts inline formatting', () => {
    expect(workItemToMd('<p><strong>bold</strong> and <em>it</em></p>')).toBe('**bold** and *it*')
    expect(workItemToMd('<p><a href="https://x.com">x</a></p>')).toBe('[x](https://x.com)')
    expect(workItemToMd('<p>use <code>foo()</code></p>')).toBe('use `foo()`')
  })

  it('converts lists', () => {
    expect(workItemToMd('<ul><li>Item 1</li><li>Item 2</li></ul>')).toBe('- Item 1\n- Item 2')
    expect(workItemToMd('<ul><li>A<ul><li>B</li></ul></li></ul>')).toBe('- A\n  - B')
    expect(workItemToMd('<ol><li>First</li><li>Second</li></ol>')).toBe('1. First\n2. Second')
  })

  it('converts blockquotes', () => {
    expect(workItemToMd('<blockquote><p>quoted</p></blockquote>')).toBe('> quoted')
  })

  it('converts code blocks', () => {
    expect(workItemToMd('<pre><code>x = 1</code></pre>')).toBe('```\nx = 1\n```')
    expect(workItemToMd('<pre><code class="language-ts">x = 1</code></pre>')).toBe('```ts\nx = 1\n```')
    expect(workItemToMd('<pre><code>a\n\n\nb</code></pre>')).toBe('```\na\n\n\nb\n```')
  })

  it('converts tables', () => {
    const md = workItemToMd('<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>')
    expect(md).toContain('| A | B |')
    expect(md).toContain('| 1 | 2 |')
  })

  it('tolerates malformed HTML', () => {
    expect(workItemToMd('<p>unclosed')).toBe('unclosed')
  })

  describe('empty ADO lines', () => {
    it('drops <div><br></div> between divs', () => {
      expect(workItemToMd('<div>a</div><div><br></div><div>b</div>')).toBe('a\n\nb')
    })

    it('drops consecutive empty lines', () => {
      expect(workItemToMd('<div>a</div><div><br></div><div><br></div><div>b</div>')).toBe('a\n\nb')
    })

    it('drops &nbsp;-only divs', () => {
      expect(workItemToMd('<div>a</div><div>&nbsp;</div><div>b</div>')).toBe('a\n\nb')
    })

    it('returns empty string for an empty line alone', () => {
      expect(workItemToMd('<div><br></div>')).toBe('')
    })

    it('drops empty lines inside blockquote and list items', () => {
      expect(workItemToMd('<blockquote><div>a</div><div><br></div><div>b</div></blockquote>')).toBe('> a\n>\n> b')
      expect(workItemToMd('<ul><li><div>a</div><div><br></div><div>b</div></li></ul>')).toBe('- a\n\n  b')
    })

    it('keeps breaks inside a paragraph with content', () => {
      expect(workItemToMd('<p>a<br><br>b</p>')).toBe('a\\\n\\\nb')
    })
  })

  it('strips non-semantic tags keeping text', () => {
    expect(workItemToMd('<p><span style="color:red">text</span></p>')).toBe('text')
  })

  describe('round trip', () => {
    const fixtures: Record<string, string> = {
      heading: '# Title',
      'bold italic': '**a** *b*',
      'nested list': '- A\n  - B\n- C',
      'ordered list': '1. First\n2. Second',
      link: '[x](https://x.com)',
      code: '```ts\nconst a = 1\n```',
      blockquote: '> quoted',
      table: '| A | B |\n| - | - |\n| 1 | 2 |',
      paragraphs: 'Para one.\n\nPara two.',
      'hard break': 'Line one  \nLine two',
      'soft break': 'Line one\nLine two',
    }
    for (const [name, md] of Object.entries(fixtures)) {
      it(name, () => {
        const html = mdToWorkItem(md)
        expect(mdToWorkItem(workItemToMd(html))).toBe(html)
      })
    }
  })
})
