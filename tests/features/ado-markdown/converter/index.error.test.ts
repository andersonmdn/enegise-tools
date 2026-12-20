import { describe, expect, it, vi } from 'vitest'
import { convert } from '@/features/ado-markdown/converter/index'

vi.mock('@/features/ado-markdown/converter/md-to-wiki', () => ({
  mdToWiki: vi.fn(),
}))

import { mdToWiki } from '@/features/ado-markdown/converter/md-to-wiki'

const mdToAdoWiki = { direction: 'md-to-ado', type: 'wiki' } as const

describe('convert error handling', () => {
  it('returns { ok: false, error } with the message when an Error is thrown', () => {
    vi.mocked(mdToWiki).mockImplementation(() => {
      throw new Error('boom')
    })
    expect(convert('# Hello', mdToAdoWiki)).toEqual({ ok: false, error: 'boom' })
  })

  it('returns a generic message when a non-Error is thrown', () => {
    vi.mocked(mdToWiki).mockImplementation(() => {
      throw 'weird'
    })
    expect(convert('# Hello', mdToAdoWiki)).toEqual({
      ok: false,
      error: 'Erro desconhecido na conversão',
    })
  })
})
