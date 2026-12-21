// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SRD_LOCAL_VALIDATOR } from '@/config/prototypes'
import { TOOLS } from '@/config/tools'

const SRC = path.resolve(import.meta.dirname, '../../../src')
const FEATURE = 'features/srd-local-validator'

function readSources(folder: string) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => {
      const full = path.join(entry.parentPath, entry.name)
      return { path: path.relative(SRC, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') }
    })
}

const validator = readSources(path.join(SRC, FEATURE))

describe('isolamento do Validador Local de SRD', () => {
  it('fica em rota de protótipo, fora das ferramentas, do menu e da busca', () => {
    expect(SRD_LOCAL_VALIDATOR.path).toBe('/prototypes/srd-local-check')
    expect(TOOLS.some((tool) => tool.path === SRD_LOCAL_VALIDATOR.path)).toBe(false)
    expect(TOOLS.some((tool) => /srd/i.test(tool.id))).toBe(false)
  })

  it('importa só React, ícones, o design system compartilhado, a API pública do parser e seus arquivos', () => {
    const allowed =
      /^(react|lucide-react|@\/components\/(ui|shared)\/.+|@\/lib\/utils|@\/features\/datawindow-editor\/syntax|\.\.?\/.+)$/
    const sources = validator.flatMap((file) =>
      [...file.text.matchAll(/(?:\bfrom|\bimport|\bimport\()\s*['"]([^'"]+)['"]/g)].map((match) => match[1]),
    )
    expect(sources).toContain('@/features/datawindow-editor/syntax')
    expect(sources.filter((source) => !allowed.test(source))).toEqual([])
  })

  it('não usa rede, armazenamento, área de transferência, console nem URL', () => {
    const forbidden =
      /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|cookie|clipboard|console|location|history|useNavigate|useSearchParams|postMessage|Worker|dangerouslySetInnerHTML|recordToolVisit)\b/
    expect(validator.filter((file) => forbidden.test(file.text)).map((file) => file.path)).toEqual([])
  })

  it('é importado só pelo roteador', () => {
    const importers = readSources(SRC).filter(
      (file) => !file.path.startsWith(`${FEATURE}/`) && file.text.includes(FEATURE),
    )
    expect(importers.map((file) => file.path)).toEqual(['app/router.tsx'])
  })

  it('não altera o editor nem o protótipo: nenhum deles importa o validador', () => {
    const others = [
      ...readSources(path.join(SRC, 'features/datawindow-editor')),
      ...readSources(path.join(SRC, 'features/datawindow-editor-prototype')),
    ]
    expect(others.filter((file) => file.text.includes('srd-local-validator'))).toEqual([])
  })
})
