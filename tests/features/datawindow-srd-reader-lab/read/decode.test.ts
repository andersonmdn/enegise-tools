// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { countLineEndings, decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { utf16, utf8 } from '../fixtures'

const TEXT = 'release 22;\r\ntext(text="ação ~"x~"" )\r\n'

describe('decodeSrdBytes: codificações aceitas', () => {
  it('UTF-8 sem BOM', () => {
    expect(decodeSrdBytes(utf8(TEXT))).toMatchObject({ ok: true, text: TEXT, encoding: 'utf-8', bom: false })
  })

  it('UTF-8 com BOM: o BOM é retirado antes do parser', () => {
    const result = decodeSrdBytes(utf8(TEXT, true))
    expect(result).toMatchObject({ ok: true, text: TEXT, encoding: 'utf-8', bom: true })
  })

  it('UTF-16 LE com BOM', () => {
    expect(decodeSrdBytes(utf16(TEXT, 'le'))).toMatchObject({ ok: true, text: TEXT, encoding: 'utf-16le', bom: true })
  })

  it('UTF-16 BE com BOM', () => {
    expect(decodeSrdBytes(utf16(TEXT, 'be'))).toMatchObject({ ok: true, text: TEXT, encoding: 'utf-16be', bom: true })
  })

  it('não altera os finais de linha', () => {
    const mixed = 'a\r\nb\nc\rd'
    const result = decodeSrdBytes(utf8(mixed))
    expect(result.ok && result.text).toBe(mixed)
  })
})

describe('decodeSrdBytes: recusas, sem fallback', () => {
  it('byte inválido em UTF-8 sem BOM (ANSI não é presumido)', () => {
    // "ação" em Windows-1252
    const result = decodeSrdBytes(Uint8Array.from([0x61, 0xe7, 0xe3, 0x6f]))
    expect(result).toMatchObject({ ok: false, encoding: 'utf-8', bom: false })
    expect(!result.ok && result.reason).toMatch(/inválidos para UTF-8.*Windows-1252/)
  })

  it('UTF-16 sem BOM aparece como nulos e é recusado', () => {
    const result = decodeSrdBytes(utf16('release 22;', 'le', false))
    expect(result).toMatchObject({ ok: false, bom: false })
    expect(!result.ok && result.reason).toMatch(/caractere nulo sem BOM/)
  })

  it('UTF-16 com número ímpar de bytes', () => {
    const bytes = utf16('ab', 'le')
    const result = decodeSrdBytes(bytes.subarray(0, bytes.length - 1))
    expect(result).toMatchObject({ ok: false, encoding: 'utf-16le', bom: true })
    expect(!result.ok && result.reason).toMatch(/ímpar/)
  })

  it('UTF-16 LE com par substituto isolado', () => {
    const result = decodeSrdBytes(Uint8Array.from([0xff, 0xfe, 0x00, 0xd8, 0x61, 0x00]))
    expect(result).toMatchObject({ ok: false, encoding: 'utf-16le' })
  })

  it.each([
    ['UTF-32 LE', [0xff, 0xfe, 0x00, 0x00, 0x61, 0x00, 0x00, 0x00]],
    ['UTF-32 BE', [0x00, 0x00, 0xfe, 0xff, 0x00, 0x00, 0x00, 0x61]],
  ])('BOM de %s não é lido como UTF-16', (_name, bytes) => {
    const result = decodeSrdBytes(Uint8Array.from(bytes))
    expect(result).toMatchObject({ ok: false, encoding: null })
    expect(!result.ok && result.reason).toMatch(/UTF-32/)
  })

  it('a mensagem de recusa não repete o conteúdo', () => {
    const result = decodeSrdBytes(Uint8Array.from([...new TextEncoder().encode('SEGREDO_'), 0xff]))
    expect(!result.ok && result.reason).not.toMatch(/SEGREDO_/)
  })
})

describe('countLineEndings', () => {
  it.each([
    ['', 'none', 0, 0, 0],
    ['a\r\nb\r\n', 'crlf', 2, 0, 0],
    ['a\nb\n', 'lf', 0, 2, 0],
    ['a\rb', 'cr', 0, 0, 1],
    ['a\r\nb\nc', 'mixed', 1, 1, 0],
  ])('%j', (text, kind, crlf, lf, cr) => {
    expect(countLineEndings(text)).toEqual({ kind, crlf, lf, cr })
  })
})
