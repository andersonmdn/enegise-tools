import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILD_INFO } from '@/features/datawindow-srd-reader-lab/build-info'
import { BETA_VERSION, latestChangelogVersion, RELEASE_NOTES, releaseNotes } from '@/features/datawindow-srd-reader-lab/components/beta'
import { fieldTypeLabel } from '@/features/datawindow-srd-reader-lab/model/fields'

const ROOT = path.resolve(import.meta.dirname, '../../..')
const CHANGELOG = readFileSync(path.join(ROOT, 'docs/datawindow-editor/CHANGELOG.md'), 'utf8')

describe('versão do Beta', () => {
  it('a versão exibida é a mais recente do changelog, e nunca uma já publicada', () => {
    expect(BETA_VERSION).toMatch(/^\d+\.\d+\.\d+-beta\.\d+$/)
    expect(latestChangelogVersion(CHANGELOG)).toBe(BETA_VERSION)
    expect(CHANGELOG.match(new RegExp(`^## ${BETA_VERSION.replace(/\./g, '\\.')} `, 'gm'))).toHaveLength(1)
  })

  it('as notas desta versão vêm do changelog, sem marcação Markdown', () => {
    expect(RELEASE_NOTES?.version).toBe(BETA_VERSION)
    expect(RELEASE_NOTES?.sections.map((section) => section.title)).toContain('Novo')
    expect(RELEASE_NOTES?.sections.flatMap((section) => section.items).join(' ')).not.toMatch(/\*\*|`/)
    expect(releaseNotes('# x\n\n## 1.0.0 — 2026-01-01\n\n### Novo\n\n- **a** `b`\n\n## 0.9.0\n\n### Novo\n\n- c', '1.0.0')).toEqual({
      version: '1.0.0',
      date: '2026-01-01',
      sections: [{ title: 'Novo', items: ['a b'] }],
    })
    expect(releaseNotes('## 1.0.0', '2.0.0')).toBeNull()
    // Versão inteira: beta.2 não casa beta.20.
    expect(releaseNotes('## 0.1.0-beta.20 — 2027-01-01\n\n### Novo\n\n- x', '0.1.0-beta.2')).toBeNull()
  })

  it('o build vem do processo de compilação: commit do GitHub Actions ou do Git local', () => {
    // Mesma regra do vite.config.ts: sem GITHUB_SHA e sem Git disponível, o commit fica `null`.
    let expected: string | null
    if (process.env.GITHUB_SHA) expected = process.env.GITHUB_SHA.slice(0, 7)
    else {
      try {
        expected = execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || null
      } catch {
        expected = null
      }
    }
    expect(BUILD_INFO.commit).toBe(expected)
    expect(typeof BUILD_INFO.dirty).toBe('boolean')
    if (process.env.GITHUB_SHA) expect(BUILD_INFO.dirty).toBe(false)
    expect(Number.isNaN(Date.parse(BUILD_INFO.builtAt))).toBe(false)
    expect(['dev', 'ci', 'local-build']).toContain(BUILD_INFO.origin)
  })
})

describe('tipo do campo em linguagem comum', () => {
  it('traduz os tipos do PowerBuilder e devolve os demais como estão', () => {
    expect(fieldTypeLabel('char(20)')).toBe('Texto (até 20 caracteres)')
    expect(fieldTypeLabel('long')).toBe('Número inteiro')
    expect(fieldTypeLabel('decimal(2)')).toBe('Número decimal (2 casas)')
    expect(fieldTypeLabel('date')).toBe('Data')
    expect(fieldTypeLabel('datetime')).toBe('Data e hora')
    expect(fieldTypeLabel('tipo_desconhecido')).toBe('tipo_desconhecido')
    expect(fieldTypeLabel(null)).toBeNull()
  })
})
