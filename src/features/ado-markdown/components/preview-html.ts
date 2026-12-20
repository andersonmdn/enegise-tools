import { defaultUrlTransform } from 'react-markdown'

/**
 * Sanitizes converter HTML output for preview rendering: neutralizes
 * dangerous URL schemes (e.g. javascript:) in href/src attributes.
 */
export function sanitizePreviewHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.body.querySelectorAll('[href], [src]').forEach((el) => {
    for (const attr of ['href', 'src']) {
      const current = el.getAttribute(attr)
      if (current === null) continue
      const safe = defaultUrlTransform(current)
      if (safe) el.setAttribute(attr, safe)
      else el.removeAttribute(attr)
    }
  })
  return doc.body.innerHTML
}
