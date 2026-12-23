import { describe, expect, it } from 'vitest'
import { parse } from '@/features/datawindow-editor/syntax'
import { adaptTree } from '@/features/datawindow-srd-reader-lab/model/adapt'
import { COVERAGE, documentCoverage } from '@/features/datawindow-srd-reader-lab/model/coverage'
import { LAB_SRD } from '../fixtures'

describe('matriz de cobertura visual', () => {
  it('nenhum tipo é declarado com suporte completo enquanto V-03 e V-04 estão pendentes', () => {
    expect(COVERAGE.filter((entry) => entry.visual === 'full')).toEqual([])
  })

  it('separa visualização de edição: tipos sem representação são somente leitura', () => {
    for (const entry of COVERAGE.filter((item) => item.visual === 'none')) expect(entry.edit).toBe('read-only')
    expect(COVERAGE.find((entry) => entry.keyword === 'column')).toMatchObject({ visual: 'partial', edit: 'experimental' })
  })

  it('resume o documento por tipo, com contagens e sem percentuais', () => {
    const coverage = documentCoverage(adaptTree(parse(LAB_SRD), LAB_SRD))
    const report = coverage.lines.find((line) => line.entry.keyword === 'report')!
    expect(report).toMatchObject({ count: 1, notDrawn: 0 })
    expect(report.entry.visual).toBe('none')
    expect(coverage.hasLimits).toBe(true)
    expect(JSON.stringify(coverage)).not.toMatch(/%/)
  })
})
