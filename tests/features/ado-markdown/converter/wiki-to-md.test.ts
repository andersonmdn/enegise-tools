import { describe, expect, it } from 'vitest'
import { wikiToMd } from '@/features/ado-markdown/converter/wiki-to-md'

describe('wikiToMd', () => {
  it('returns empty string for empty or whitespace input', () => {
    expect(wikiToMd('')).toBe('')
    expect(wikiToMd('   ')).toBe('')
  })

  it('keeps standard Markdown', () => {
    expect(wikiToMd('# Title')).toBe('# Title')
    expect(wikiToMd('**bold** and *italic*')).toBe('**bold** and *italic*')
    expect(wikiToMd('[link](https://example.com)')).toBe('[link](https://example.com)')
    expect(wikiToMd('| A | B |\n| - | - |\n| 1 | 2 |')).toContain('| A | B |')
  })

  describe('mermaid blocks', () => {
    const fenced = '```mermaid\ngraph TD\nA[x_y]-->B\n```'

    it('converts ::: mermaid blocks to fences', () => {
      expect(wikiToMd('::: mermaid\ngraph TD\nA[x_y]-->B\n:::')).toBe(fenced)
    })

    it('accepts :::mermaid without space and trailing spaces', () => {
      expect(wikiToMd(':::mermaid\ngraph TD\nA[x_y]-->B\n:::')).toBe(fenced)
      expect(wikiToMd('::: mermaid  \ngraph TD\nA[x_y]-->B\n:::  ')).toBe(fenced)
    })

    it('handles CRLF line endings', () => {
      const out = wikiToMd('::: mermaid\r\ngraph TD\r\nA[x_y]-->B\r\n:::')
      expect(out).toBe(fenced)
      expect(out).not.toContain('\r')
    })

    it('converts several blocks in one document', () => {
      expect(wikiToMd('::: mermaid\nA-->B\n:::\n\ntext\n\n::: mermaid\nC-->D\n:::')).toBe(
        '```mermaid\nA-->B\n```\n\ntext\n\n```mermaid\nC-->D\n```',
      )
    })

    it('keeps a blank line inside the diagram', () => {
      expect(wikiToMd('::: mermaid\nA-->B\n\nC-->D\n:::')).toBe('```mermaid\nA-->B\n\nC-->D\n```')
    })

    it('converts an empty block', () => {
      expect(wikiToMd('::: mermaid\n:::')).toBe('```mermaid\n```')
    })

    it('leaves an unclosed block alone without throwing', () => {
      let out = ''
      expect(() => {
        out = wikiToMd('::: mermaid\ngraph TD')
      }).not.toThrow()
      expect(out).toContain('graph TD')
    })

    it('does not convert a mermaid block shown inside a code fence', () => {
      const src = '```\n::: mermaid\nA-->B\n:::\n```'
      expect(wikiToMd(src)).toBe(src)
    })
  })

  describe('table of contents', () => {
    it('turns [[_TOC_]] into an HTML comment', () => {
      expect(wikiToMd('[[_TOC_]]')).toBe('<!-- [[_TOC_]] -->')
      expect(wikiToMd('[[_TOC_]]\n\n# Title')).toBe('<!-- [[_TOC_]] -->\n\n# Title')
    })

    it('leaves [[_TOC_]] in inline code and fences unchanged', () => {
      expect(wikiToMd('use `[[_TOC_]]` here')).toBe('use `[[_TOC_]]` here')
      expect(wikiToMd('```\n[[_TOC_]]\n```')).toBe('```\n[[_TOC_]]\n```')
    })
  })

  it('preserves alerts unescaped', () => {
    expect(wikiToMd('> [!NOTE]\n> Body text')).toBe('> [!NOTE]\n> Body text')
    expect(wikiToMd('> [!WARNING]\n> Careful')).toBe('> [!WARNING]\n> Careful')
  })

  it('collapses extra blank lines between paragraphs but not inside fences', () => {
    expect(wikiToMd('Para one.\n\n\n\nPara two.')).toBe('Para one.\n\nPara two.')
    const code = '```\na\n\n\nb\n```'
    expect(wikiToMd(code)).toBe(code)
  })
})
