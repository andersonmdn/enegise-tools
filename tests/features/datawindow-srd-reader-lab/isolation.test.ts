// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { SRD_READER_LAB } from '@/config/prototypes'
import { TOOLS } from '@/config/tools'

const SRC = path.resolve(import.meta.dirname, '../../../src')
const FEATURE = 'features/datawindow-srd-reader-lab'

function readSources(folder: string) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => {
      const full = path.join(entry.parentPath, entry.name)
      return { path: path.relative(SRC, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') }
    })
}

const lab = readSources(path.join(SRC, FEATURE))
const importsOf = (files: { text: string }[]) =>
  files.flatMap((file) =>
    [...file.text.matchAll(/(?:\bfrom|\bimport|\bimport\()\s*['"]([^'"]+)['"]/g)].map((match) => match[1]),
  )

describe('isolamento do Laboratório de Leitura de SRD', () => {
  it('fica em rota de protótipo, fora das ferramentas, do menu e da busca', () => {
    expect(SRD_READER_LAB.path).toBe('/prototypes/srd-reader-lab')
    expect(TOOLS.some((tool) => tool.path === SRD_READER_LAB.path)).toBe(false)
    expect(TOOLS.some((tool) => /srd|reader/i.test(tool.id))).toBe(false)
  })

  it('importa só React, ícones, o design system, a API pública do parser e seus arquivos', () => {
    const allowed =
      /^(react|lucide-react|@\/components\/(ui|shared)\/.+|@\/lib\/utils|@\/features\/datawindow-editor\/syntax|\.\.?\/.+)$/
    const sources = importsOf(lab)
    expect(sources).toContain('@/features/datawindow-editor/syntax')
    expect(sources.filter((source) => !allowed.test(source))).toEqual([])
  })

  it('não usa rede, armazenamento, área de transferência, console, URL nem HTML bruto', () => {
    const forbidden =
      /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|localStorage|sessionStorage|indexedDB|Dexie|cookie|clipboard|console|location|history|useNavigate|useSearchParams|postMessage|Worker|dangerouslySetInnerHTML|recordToolVisit|eval)\b/
    expect(lab.filter((file) => forbidden.test(file.text)).map((file) => file.path)).toEqual([])
  })

  it('só o módulo de download cria um link temporário, e ele é liberado', () => {
    const creators = lab.filter((file) => /\b(createObjectURL|download\s*=|\.download\b)/.test(file.text)).map((file) => file.path)
    expect(creators).toEqual([`${FEATURE}/edit/download.ts`])
    const download = lab.find((file) => file.path === `${FEATURE}/edit/download.ts`)!.text
    expect(download).toContain('URL.revokeObjectURL(url)')
    // Nenhum endereço de rede: só o link `blob:` criado na própria aba.
    expect(download).not.toMatch(/https?:|\bsrc\b|\bhref\s*=\s*['"`]/)
  })

  it('não carrega imagens nem recursos citados no SRD', () => {
    expect(lab.filter((file) => /<(img|image|iframe|object|embed|link)\b|\bsrc=/.test(file.text)).map((file) => file.path)).toEqual([])
  })

  it('o parsing fica fora dos componentes React', () => {
    const components = lab.filter((file) => file.path.endsWith('.tsx'))
    expect(components.filter((file) => /\bparse\(|datawindow-editor\/syntax/.test(file.text)).map((file) => file.path)).toEqual([])
  })

  it('é importado só pelo roteador', () => {
    const importers = readSources(SRC).filter(
      (file) => !file.path.startsWith(`${FEATURE}/`) && file.text.includes(FEATURE),
    )
    expect(importers.map((file) => file.path)).toEqual(['app/router.tsx'])
  })

  it('não depende do protótipo visual nem do validador, e nenhum deles depende dele', () => {
    expect(lab.filter((file) => /datawindow-editor-prototype|srd-local-validator/.test(file.text))).toEqual([])
    const others = [
      ...readSources(path.join(SRC, 'features/datawindow-editor')),
      ...readSources(path.join(SRC, 'features/datawindow-editor-prototype')),
      ...readSources(path.join(SRC, 'features/srd-local-validator')),
    ]
    expect(others.filter((file) => file.text.includes('srd-reader-lab'))).toEqual([])
  })
})
