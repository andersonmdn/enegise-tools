// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { loadSrd } from '@/features/datawindow-srd-reader-lab/read/load'
import { checkFile, MAX_FILE_BYTES, readFileBytes } from '@/features/datawindow-srd-reader-lab/read/read-file'
import { CROSSTAB_LIKE_SRD, INVALID_POSITION, INVALID_SRD, LAB_SRD, LAB_STATEMENTS, SECRET, utf16, utf8 } from '../fixtures'

const FILE = { name: 'd_ficticio.srd', size: 1 }

describe('loadSrd', () => {
  it('UTF-16 LE com BOM e CRLF: decodifica, interpreta e monta o documento', () => {
    const result = loadSrd(FILE, utf16(LAB_SRD, 'le'))
    expect(result.status).toBe('loaded')
    if (result.status !== 'loaded') return
    expect(result.decoding).toMatchObject({ encoding: 'utf-16le', bom: true, lineEndings: { kind: 'crlf' } })
    expect(result.document.elements).toHaveLength(LAB_STATEMENTS)
  })

  it('UTF-8 sem BOM e LF', () => {
    const result = loadSrd(FILE, utf8(LAB_SRD.replaceAll('\r\n', '\n')))
    expect(result).toMatchObject({ status: 'loaded', decoding: { encoding: 'utf-8', bom: false, lineEndings: { kind: 'lf' } } })
  })

  it('UTF-8 com BOM: o parser recebe o texto sem o BOM', () => {
    expect(loadSrd(FILE, utf8(LAB_SRD, true))).toMatchObject({ status: 'loaded', decoding: { bom: true } })
  })

  it('arquivo sem bytes', () => {
    expect(loadSrd(FILE, new Uint8Array())).toEqual({ status: 'empty', file: FILE, decoding: null })
  })

  it('só BOM e espaços também é vazio, sem chamar o parser', () => {
    expect(loadSrd(FILE, utf8(' \r\n', true))).toMatchObject({ status: 'empty', decoding: { bom: true } })
  })

  it('codificação não suportada para antes do parser', () => {
    expect(loadSrd(FILE, Uint8Array.from([0x61, 0xe9]))).toMatchObject({ status: 'encoding-error', encoding: 'utf-8' })
  })

  it('erro de sintaxe: posição do parser, sem documento parcial', () => {
    const result = loadSrd(FILE, utf8(INVALID_SRD))
    expect(result).toMatchObject({ status: 'syntax-error', error: { ...INVALID_POSITION, parserLimit: null } })
    expect('document' in result).toBe(false)
  })

  it('aponta a coincidência com a forma de Crosstab, sem afirmar que é uma', () => {
    const result = loadSrd(FILE, utf8(CROSSTAB_LIKE_SRD))
    expect(result).toMatchObject({ status: 'syntax-error', error: { line: 2, column: 7 } })
    expect(result.status === 'syntax-error' && result.error.parserLimit).toMatch(/Crosstab/)
  })

  it('"[" que não vem logo depois de um nome não ganha a explicação de Crosstab', () => {
    const result = loadSrd(FILE, utf8('release 22;\n[1](x=1)'))
    expect(result).toMatchObject({ status: 'syntax-error', error: { line: 2, column: 1, parserLimit: null } })
  })

  it('erro de sintaxe em outro ponto não ganha a explicação de Crosstab', () => {
    const result = loadSrd(FILE, utf8('release 22;\ntext(x="[1" '))
    expect(result.status === 'syntax-error' && result.error.parserLimit).toBeNull()
  })
})

describe('checkFile e readFileBytes', () => {
  it('aceita .srd em qualquer caixa', () => {
    expect(checkFile({ name: 'a.SRD', size: 10 })).toEqual({ ok: true })
  })

  it('recusa outra extensão', () => {
    expect(checkFile({ name: 'a.srd.txt', size: 10 })).toMatchObject({ ok: false })
  })

  it('recusa arquivo acima do limite antes de ler', () => {
    expect(checkFile({ name: 'a.srd', size: MAX_FILE_BYTES + 1 })).toMatchObject({ ok: false, reason: expect.stringMatching(/limite/) })
  })

  it('lê os bytes do Blob', async () => {
    const bytes = utf8('release 22;')
    expect(await readFileBytes(new Blob([bytes]))).toEqual({ ok: true, bytes })
  })

  it('falha de leitura vira mensagem própria, sem o erro original', async () => {
    const broken = { arrayBuffer: () => Promise.reject(new Error(SECRET)) } as unknown as Blob
    const result = await readFileBytes(broken)
    expect(result).toMatchObject({ ok: false })
    expect(JSON.stringify(result)).not.toContain(SECRET)
  })
})

describe('loadSrd: tempos e volume', () => {
  it('informa o tempo de cada etapa, sem depender de valores fixos', () => {
    const result = loadSrd(FILE, utf8(LAB_SRD))
    expect(result.status).toBe('loaded')
    if (result.status !== 'loaded') return
    for (const value of Object.values(result.timings)) expect(value).toBeGreaterThanOrEqual(0)
    expect(Object.keys(result.timings)).toEqual(['decode', 'parse', 'adapt'])
  })

  it('documento sintético logo abaixo do limite de tamanho abre inteiro, com posições exatas', () => {
    const lines = ['release 22;', 'datawindow(units=0 )', 'detail(height=2000 )']
    let size = 0
    for (let i = 0; size < MAX_FILE_BYTES - 200_000; i++) {
      const line = `text(band=detail text="r${i}" x="${(i % 50) * 40}" y="${(Math.floor(i / 50) % 100) * 20}" height="16" width="38" font.face="Arial" name=t_${i} )`
      lines.push(line)
      size += line.length + 2
    }
    const bytes = utf8(lines.join('\r\n'))
    expect(bytes.length).toBeLessThanOrEqual(MAX_FILE_BYTES)
    expect(checkFile({ name: 'a.srd', size: bytes.length })).toEqual({ ok: true })
    const result = loadSrd({ name: 'a.srd', size: bytes.length }, bytes)
    expect(result.status).toBe('loaded')
    if (result.status !== 'loaded') return
    expect(result.document.elements).toHaveLength(lines.length)
    expect(result.document.source.status).toBe('exact')
    expect(result.document.elements.at(-1)!.span!.line).toBe(lines.length)
  }, 30_000)
})
