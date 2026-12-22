import { describe, expect, it } from 'vitest'
import { parse } from '@/features/datawindow-editor/syntax'
import { encodeInteger, encodeText } from '@/features/datawindow-srd-reader-lab/edit/codecs'
import { checkExportName, encodeSrdText, prepareExport, suggestExportName, type OriginalSource } from '@/features/datawindow-srd-reader-lab/edit/export'
import { applyEdits, type AttrEdit } from '@/features/datawindow-srd-reader-lab/edit/tree-edit'
import { findAttr } from '@/features/datawindow-srd-reader-lab/model/values'
import { countLineEndings } from '@/features/datawindow-srd-reader-lab/read/decode'
import { loadSrd } from '@/features/datawindow-srd-reader-lab/read/load'
import { LAB_SRD, utf16, utf8 } from '../fixtures'

function loaded(bytes: Uint8Array) {
  const result = loadSrd({ name: 'd_lab_ficticio.srd', size: bytes.length }, bytes)
  if (result.status !== 'loaded') throw new Error(result.status)
  return result
}

function sourceOf(result: ReturnType<typeof loaded>): OriginalSource {
  return { ...result.original, encoding: result.decoding.encoding, bom: result.decoding.bom, lineEndings: result.decoding.lineEndings }
}

/** Edições sobre o elemento de nome `name`, com valores já no formato do editor. */
function editsFor(result: ReturnType<typeof loaded>, name: string, values: Record<string, string>): AttrEdit[] {
  const element = result.document.elements.find((candidate) => candidate.name === name)!
  return Object.entries(values).map(([attr, value]) => {
    const attrIndex = element.attrs!.findIndex((candidate) => candidate.name === attr)
    const before = element.attrs![attrIndex].raw
    const encoded = attr === 'text' ? encodeText(value, before) : encodeInteger(value, before)
    if (!encoded.ok) throw new Error(encoded.error)
    return { ref: { itemKey: element.id, attrIndex }, name: attr, before, after: encoded.raw }
  })
}

describe('exportação: editar, exportar e reabrir', () => {
  it.each([
    ['UTF-16 LE com BOM e CRLF', utf16(LAB_SRD, 'le')],
    ['UTF-16 BE com BOM e CRLF', utf16(LAB_SRD, 'be')],
    ['UTF-8 sem BOM e LF', utf8(LAB_SRD.replace(/\r\n/g, '\n'))],
    ['UTF-8 com BOM', utf8(LAB_SRD, true)],
  ])('%s: só os valores alterados mudam, e a reimportação os confirma', (_label, bytes) => {
    const result = loaded(bytes)
    const edits = editsFor(result, 't_nome', { text: 'Descrição "nova"\ncom acento', x: '150', y: '12', width: '200', height: '20' })
    const working = applyEdits(result.original.tree, edits, 'after')

    const exported = prepareExport(sourceOf(result), working)
    if (!exported.ok) throw new Error(exported.reason)
    expect(exported.report.diffs).toHaveLength(5)
    expect(exported.report.encoding).toBe(result.decoding.encoding)
    expect(exported.report.bom).toBe(result.decoding.bom)
    expect(exported.report.lineEndings).toEqual(result.decoding.lineEndings)

    // Os bytes do início (BOM, cabeçalho) e do fim (data(...)) são os do original.
    const head = bytes.slice(0, 40)
    expect([...exported.bytes.slice(0, 40)]).toEqual([...head])
    expect([...exported.bytes.slice(-40)]).toEqual([...bytes.slice(-40)])

    const again = loaded(exported.bytes)
    expect(again.decoding.encoding).toBe(result.decoding.encoding)
    expect(again.decoding.bom).toBe(result.decoding.bom)
    const element = again.document.elements.find((candidate) => candidate.name === 't_nome')!
    expect(element.geometry).toEqual({ kind: 'box', x: 150, y: 12, width: 200, height: 20 })
    expect(findAttr(element.attrs, 'text')?.value).toBe('Descrição "nova"\r\ncom acento')
    // Tudo o mais continua igual: mesmas instruções, mesmos valores.
    const before = result.document.elements.filter((candidate) => candidate.name !== 't_nome').map((e) => e.attrs?.map((a) => a.raw) ?? e.rawText)
    const after = again.document.elements.filter((candidate) => candidate.name !== 't_nome').map((e) => e.attrs?.map((a) => a.raw) ?? e.rawText)
    expect(after).toEqual(before)
  })

  it('column e linha: geometria alterada, table(...) e data(...) intactos', () => {
    const result = loaded(utf8(LAB_SRD))
    const column = result.document.elements.find((candidate) => candidate.control === 'column')!
    const xIndex = column.attrs!.findIndex((attr) => attr.name === 'x')
    const line = editsFor(result, 'l_sep', { x1: '5', y1: '30', x2: '390', y2: '30' })
    const working = applyEdits(
      result.original.tree,
      [{ ref: { itemKey: column.id, attrIndex: xIndex }, name: 'x', before: '"10"', after: '"40"' }, ...line],
      'after',
    )
    const exported = prepareExport(sourceOf(result), working)
    if (!exported.ok) throw new Error(exported.reason)
    const text = new TextDecoder().decode(exported.bytes)
    expect(text).toContain('column(band=detail id=1 alignment="0" border="0" color="0" x="40" y="4"')
    expect(text).toContain('line(band=header x1="5" y1="30" x2="390" y2="30"')
    const keep = (source: string) => source.split('\r\n').filter((row) => /^(table|data|retrieve| column| retrieve)/.test(row))
    expect(keep(text)).toEqual(keep(LAB_SRD))
    expect(countLineEndings(text)).toEqual(countLineEndings(LAB_SRD))
  })

  it('sem alterações, o arquivo exportado é idêntico ao original', () => {
    const bytes = utf16(LAB_SRD, 'le')
    const result = loaded(bytes)
    const exported = prepareExport(sourceOf(result), result.original.tree)
    expect(exported.ok && [...exported.bytes]).toEqual([...bytes])
  })

  it('bloqueia exportação se a estrutura mudou ou se a codificação perderia caracteres', () => {
    const result = loaded(utf8(LAB_SRD))
    const structural = parse(result.original.text.replace('htmltable(border="1" )\r\n', ''))
    expect(prepareExport(sourceOf(result), structural)).toMatchObject({ ok: false, reason: expect.stringMatching(/estrutura/) })

    const [edit] = editsFor(result, 't_nome', { text: 'x' })
    const lone = applyEdits(result.original.tree, [{ ...edit, after: '"\uD800"' }], 'after')
    expect(prepareExport(sourceOf(result), lone)).toMatchObject({ ok: false, reason: expect.stringMatching(/codificado/) })
  })

  it('codifica UTF-16 nas duas ordens com o BOM certo', () => {
    expect([...encodeSrdText('A', 'utf-16le', true)]).toEqual([0xff, 0xfe, 0x41, 0x00])
    expect([...encodeSrdText('A', 'utf-16be', true)]).toEqual([0xfe, 0xff, 0x00, 0x41])
    expect([...encodeSrdText('é', 'utf-8', false)]).toEqual([0xc3, 0xa9])
  })

  it('nome do novo arquivo: sugerido, editável e nunca o do original', () => {
    expect(suggestExportName('dw_exemplo.srd')).toBe('dw_exemplo_editado.srd')
    expect(checkExportName('saida', 'dw_exemplo.srd')).toEqual({ ok: true, name: 'saida.srd' })
    expect(checkExportName('DW_EXEMPLO.SRD', 'dw_exemplo.srd')).toMatchObject({ ok: false })
    expect(checkExportName('a/b.srd', 'dw_exemplo.srd')).toMatchObject({ ok: false })
    expect(checkExportName('  ', 'dw_exemplo.srd')).toMatchObject({ ok: false })
  })
})
