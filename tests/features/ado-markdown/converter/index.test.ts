import { describe, expect, it } from 'vitest'
import { convert } from '@/features/ado-markdown/converter/index'
import type { ConversionMode } from '@/features/ado-markdown/types'

const mdToAdoWorkItem: ConversionMode = { direction: 'md-to-ado', type: 'work-item' }
const mdToAdoWiki: ConversionMode = { direction: 'md-to-ado', type: 'wiki' }
const adoToMdWorkItem: ConversionMode = { direction: 'ado-to-md', type: 'work-item' }
const adoToMdWiki: ConversionMode = { direction: 'ado-to-md', type: 'wiki' }
const allModes = [mdToAdoWorkItem, mdToAdoWiki, adoToMdWorkItem, adoToMdWiki]

describe('convert', () => {
  it('returns empty value for empty or whitespace input in all modes', () => {
    for (const mode of allModes) {
      expect(convert('', mode)).toEqual({ ok: true, value: '' })
      expect(convert('   ', mode)).toEqual({ ok: true, value: '' })
    }
  })

  it('dispatches md-to-ado/work-item to mdToWorkItem', () => {
    expect(convert('# Hello', mdToAdoWorkItem)).toEqual({ ok: true, value: '<h1>Hello</h1>' })
  })

  it('dispatches md-to-ado/wiki to mdToWiki', () => {
    expect(convert('# Hello', mdToAdoWiki)).toEqual({ ok: true, value: '# Hello' })
  })

  it('dispatches ado-to-md/work-item to workItemToMd', () => {
    expect(convert('<h1>Hello</h1>', adoToMdWorkItem)).toEqual({ ok: true, value: '# Hello' })
  })

  it('dispatches ado-to-md/wiki to wikiToMd (not the md converter)', () => {
    expect(convert('[[_TOC_]]', adoToMdWiki)).toEqual({ ok: true, value: '<!-- [[_TOC_]] -->' })
  })

  it('does not throw on malformed HTML in ado-to-md/work-item', () => {
    expect(() => convert('<broken', adoToMdWorkItem)).not.toThrow()
  })
})
