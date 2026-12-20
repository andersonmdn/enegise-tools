// @vitest-environment jsdom
import { describe, it, expect } from 'vitest'
import { sanitizePreviewHtml } from '@/features/ado-markdown/components/preview-html'

describe('sanitizePreviewHtml', () => {
  it('removes javascript: href but keeps link text', () => {
    const out = sanitizePreviewHtml('<p><a href="javascript:alert(1)">x</a></p>')
    expect(out).not.toContain('javascript')
    expect(out).not.toContain('href')
    expect(out).toContain('>x</a>')
  })

  it('removes mixed-case javascript: href', () => {
    const out = sanitizePreviewHtml('<a href="JaVaScRiPt:alert(1)">x</a>')
    expect(out).not.toMatch(/javascript/i)
  })

  it('removes whitespace-obfuscated javascript: href', () => {
    const out = sanitizePreviewHtml('<a href="java&#10;script:alert(1)">x</a>')
    expect(out).not.toMatch(/script:/i)
    expect(out).not.toContain('href')
  })

  it('removes javascript: img src', () => {
    const out = sanitizePreviewHtml('<img src="javascript:alert(1)" alt="a">')
    expect(out).not.toContain('javascript')
    expect(out).not.toContain('src')
  })

  it('keeps safe urls', () => {
    for (const url of ['https://example.com/a', 'mailto:a@b.com', '/rel/path', '#anchor']) {
      const out = sanitizePreviewHtml(`<a href="${url}">x</a>`)
      expect(out).toContain(`href="${url}"`)
    }
  })

  it('leaves ordinary html unchanged', () => {
    const html = '<h1>T</h1><p>a <strong>b</strong></p><ul><li>c</li></ul>'
    expect(sanitizePreviewHtml(html)).toBe(html)
  })
})
