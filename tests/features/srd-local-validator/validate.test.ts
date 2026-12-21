// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import * as syntax from '@/features/datawindow-editor/syntax'
import { validateSrd } from '@/features/srd-local-validator/validate'
import { INVALID_POSITION, INVALID_SRD, SECRET, VALID_COUNTS, VALID_SRD } from './fixtures'

vi.mock('@/features/datawindow-editor/syntax', { spy: true })

describe('validateSrd', () => {
  it('aceita um SRD válido e conta instruções, conteúdo bruto e atributos', () => {
    const result = validateSrd(VALID_SRD)
    expect(result).toMatchObject({ status: 'valid', ...VALID_COUNTS, textMatches: true, firstDifference: null })
  })

  it('usa parse e print do módulo syntax, sem reimplementá-los', () => {
    vi.mocked(syntax.parse).mockClear()
    vi.mocked(syntax.print).mockClear()
    validateSrd(VALID_SRD)
    expect(syntax.parse).toHaveBeenCalledWith(VALID_SRD)
    expect(syntax.print).toHaveBeenCalledWith(vi.mocked(syntax.parse).mock.results[0].value)
  })

  it('compara o texto reconstruído com o original', () => {
    const tree = syntax.parse(VALID_SRD)
    expect(syntax.print(tree)).toBe(VALID_SRD)
    expect(validateSrd(VALID_SRD)).toMatchObject({ textMatches: true })
  })

  it('aponta a primeira diferença quando o texto reconstruído diverge', () => {
    // Só simula a divergência: o parser real não deve produzi-la.
    vi.mocked(syntax.print).mockReturnValueOnce(VALID_SRD.replace('release 22;', 'release 23;'))
    expect(validateSrd(VALID_SRD)).toMatchObject({
      status: 'valid',
      textMatches: false,
      firstDifference: { line: 2, column: 10 },
    })
  })

  it('aponta o fim do texto mais curto quando um é prefixo do outro', () => {
    vi.mocked(syntax.print).mockReturnValueOnce(VALID_SRD.slice(0, -2))
    expect(validateSrd(VALID_SRD)).toMatchObject({ textMatches: false, firstDifference: { line: 10, column: 28 } })
  })

  it('preserva elementos posicionais e valores como estão no texto', () => {
    const tree = syntax.parse(VALID_SRD)
    const data = tree.items.find((item) => item.keyword === 'data')
    expect(data?.body).toEqual({ kind: 'raw', text: '("SEGREDO_VALOR",null,)' })
    const text = tree.items.find((item) => item.keyword === 'text')
    expect(text?.body.kind === 'attrs' && text.body.attrs.find((a) => a.name === 'text')?.raw).toBe(
      '"SEGREDO_ROTULO"',
    )
  })

  it('recusa um SRD inválido com linha e coluna', () => {
    expect(validateSrd(INVALID_SRD)).toMatchObject({ status: 'invalid', position: INVALID_POSITION })
  })

  it('conta linhas com CRLF, LF e CR isolado', () => {
    const source = 'release 22;\r\nheader(height=1 )\rdetail(height=1 )\ntext(=1)'
    expect(validateSrd(source)).toMatchObject({ status: 'invalid', position: { line: 4, column: 6 } })
  })

  it.each([[''], ['   '], ['\r\n\t\n']])('trata texto vazio sem chamar o parser: %j', (text) => {
    vi.mocked(syntax.parse).mockClear()
    expect(validateSrd(text)).toEqual({ status: 'empty' })
    expect(syntax.parse).not.toHaveBeenCalled()
  })

  it('não lança e não informa posição para erro que não é de sintaxe', () => {
    vi.mocked(syntax.parse).mockImplementationOnce(() => {
      throw new RangeError(`Maximum call stack size exceeded ${SECRET}`)
    })
    expect(validateSrd(VALID_SRD)).toEqual({ status: 'invalid', position: null, elapsedMs: expect.any(Number) })
  })

  it('não carrega texto do SRD nem a mensagem do parser no resultado', () => {
    const results = [validateSrd(VALID_SRD), validateSrd(INVALID_SRD)]
    for (const result of results) {
      const serialized = JSON.stringify(result)
      expect(serialized).not.toContain(SECRET)
      expect(serialized).not.toMatch(/release|esperado|text\(/)
      expect(Object.values(result).every((value) => typeof value !== 'string' || value === result.status)).toBe(true)
    }
  })

  it('mede o tempo de processamento', () => {
    const now = vi.fn().mockReturnValueOnce(10).mockReturnValueOnce(12.5)
    expect(validateSrd(VALID_SRD, now)).toMatchObject({ elapsedMs: 2.5 })
  })

  it('valida um texto grande em tempo razoável', () => {
    const body = Array.from({ length: 20_000 }, (_, i) => `text(band=detail text="t${i}" x="${i}" y="4" )`)
    const source = ['release 22;', ...body].join('\r\n')
    const result = validateSrd(source)
    expect(result).toMatchObject({ status: 'valid', statements: 20_001, textMatches: true })
    expect(result.status === 'valid' && result.elapsedMs).toBeLessThan(2000)
  })
})
