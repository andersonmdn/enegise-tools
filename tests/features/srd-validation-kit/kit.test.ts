import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parse, print, type SrdTree } from '@/features/datawindow-editor/syntax'
import { encodeSrdText, prepareExport } from '@/features/datawindow-srd-reader-lab/edit/export'
import {
  attrRaw,
  createControl,
  declaredBands,
  duplicateControls,
  moveToBand,
  nameOf,
  patchItems,
  readGeometry,
  writeAttr,
} from '@/features/datawindow-srd-reader-lab/edit/structure'
import { pickColumnTemplate, pickTemplate } from '@/features/datawindow-srd-reader-lab/edit/templates'
import { adaptTree } from '@/features/datawindow-srd-reader-lab/model/adapt'
import { dataFields } from '@/features/datawindow-srd-reader-lab/model/fields'
import { countLineEndings, decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { BITMAP_FILE, KIT_FOLDER, KIT_SCENARIOS } from '@/features/srd-validation-kit/scenarios'
import { KIT_SOURCES, kitText } from './sources'

/**
 * Kit de validação da etapa 7: os arquivos públicos coincidem byte a byte com `sources.ts`, abrem no
 * laboratório e cada operação do roteiro exporta e reimporta preservando codificação, BOM, CRLF e
 * `table(...)`. Para regenerar os arquivos: `SRD_KIT_WRITE=1 pnpm vitest run tests/features/srd-validation-kit`.
 */

const FOLDER = path.resolve(import.meta.dirname, '../../../public', KIT_FOLDER)
const WRITE = process.env.SRD_KIT_WRITE === '1'

/** BMP 24 bits 32×32 sintético: quadriculado azul e amarelo com uma diagonal preta. */
function syntheticBitmap(): Uint8Array {
  const size = 32
  const row = size * 3
  const pixels = row * size
  const bytes = new Uint8Array(54 + pixels)
  const view = new DataView(bytes.buffer)
  bytes.set([0x42, 0x4d])
  view.setUint32(2, bytes.length, true)
  view.setUint32(10, 54, true)
  view.setUint32(14, 40, true)
  view.setInt32(18, size, true)
  view.setInt32(22, size, true)
  view.setUint16(26, 1, true)
  view.setUint16(28, 24, true)
  view.setUint32(34, pixels, true)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const at = 54 + y * row + x * 3
      // Ordem BGR.
      const color = x === y ? [0, 0, 0] : ((x >> 3) + (y >> 3)) % 2 === 0 ? [200, 80, 20] : [40, 210, 240]
      bytes.set(color, at)
    }
  }
  return bytes
}

function bytesOf(file: string): Uint8Array {
  return new Uint8Array(readFileSync(path.join(FOLDER, file)))
}

if (WRITE) {
  mkdirSync(FOLDER, { recursive: true })
  for (const source of KIT_SOURCES) writeFileSync(path.join(FOLDER, source.file), encodeSrdText(kitText(source), 'utf-16le', true))
  writeFileSync(path.join(FOLDER, BITMAP_FILE), syntheticBitmap())
}

interface Opened {
  readonly text: string
  readonly tree: SrdTree
}

function open(file: string): Opened {
  const decoded = decodeSrdBytes(bytesOf(file))
  if (!decoded.ok) throw new Error(`não decodificou ${file}`)
  expect(decoded.encoding).toBe('utf-16le')
  expect(decoded.bom).toBe(true)
  return { text: decoded.text, tree: parse(decoded.text) }
}

const tableOf = (text: string) => text.slice(text.indexOf('table('), text.indexOf(' )', text.indexOf('table(')) + 2)

/** Exporta, reimporta e confere a preservação; devolve a árvore relida. */
function roundTrip(file: string, original: Opened, working: SrdTree): SrdTree {
  const result = prepareExport(
    { text: original.text, tree: original.tree, encoding: 'utf-16le', bom: true, lineEndings: countLineEndings(original.text) },
    working,
  )
  if (!result.ok) throw new Error(`${file}: ${result.reason}`)
  expect([...result.bytes.slice(0, 2)]).toEqual([0xff, 0xfe])
  const reread = decodeSrdBytes(result.bytes)
  if (!reread.ok) throw new Error('não releu')
  expect(reread.encoding).toBe('utf-16le')
  expect(reread.text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
  expect(tableOf(reread.text)).toBe(tableOf(original.text))
  const tree = parse(reread.text)
  expect(print(tree)).toBe(reread.text)
  return tree
}

const named = (tree: SrdTree, name: string) => tree.items.find((item) => nameOf(item) === name)!
const minter = () => {
  let n = 0
  return () => `k${++n}`
}

describe('kit de validação: arquivos publicados', () => {
  it('cada cenário aponta para um arquivo existente; nenhum arquivo sobra', () => {
    expect(KIT_SCENARIOS.map((scenario) => scenario.file)).toEqual(KIT_SOURCES.map((source) => source.file))
    for (const scenario of KIT_SCENARIOS) {
      for (const file of [scenario.file, ...(scenario.extras ?? []).map((extra) => extra.file)]) expect(existsSync(path.join(FOLDER, file)), file).toBe(true)
    }
  })

  it.each(KIT_SOURCES.map((source) => [source.file, source] as const))('%s coincide com sources.ts, em UTF-16 LE com BOM e só CRLF', (file, source) => {
    expect(bytesOf(file)).toEqual(encodeSrdText(kitText(source), 'utf-16le', true))
    const { text, tree } = open(file)
    expect(print(tree)).toBe(text)
    expect(text.replace(/\r\n/g, '')).not.toMatch(/[\r\n]/)
    // Sintético e seguro: External (sem SQL), sem $$HEX$$, sem tabulação, sem caminho absoluto.
    expect(text).not.toMatch(/retrieve=|\$\$HEX|\t|[A-Za-z]:\\|select /i)
    const document = adaptTree(tree, text)
    expect(document.elements.filter((element) => element.category === 'unrepresented')).toHaveLength(0)
    expect(document.elements.filter((element) => element.category === 'control').every((element) => element.geometry)).toBe(true)
  })

  it('a imagem de teste é um BMP 24 bits 32×32 válido', () => {
    const bytes = bytesOf(BITMAP_FILE)
    expect(bytes).toEqual(syntheticBitmap())
    const view = new DataView(bytes.buffer)
    expect(String.fromCharCode(bytes[0], bytes[1])).toBe('BM')
    expect(view.getUint32(2, true)).toBe(bytes.length)
    expect([view.getInt32(18, true), view.getInt32(22, true), view.getUint16(28, true)]).toEqual([32, 32, 24])
  })
})

describe('kit de validação: operações do roteiro no laboratório', () => {
  it('01 Column repetida: dois objetos do mesmo campo; inserir o terceiro e mover', () => {
    const original = open('val07_01_column_repetida.srd')
    const document = adaptTree(original.tree, original.text)
    const fields = dataFields(document)
    expect(fields.map((field) => field.usages.length)).toEqual([1, 2])
    const pick = pickColumnTemplate(document.elements, fields[1].id)
    if (!pick.ok || pick.source !== 'document') throw new Error('sem modelo')
    let working = createControl(original.tree, { templateKey: pick.element.id, band: 'detail', geometry: { kind: 'box', x: 37, y: 20, width: 300, height: 64 }, text: null, fieldIndex: fields[1].index }, 'k1')
    working = patchItems(working, ['k1'], (item) => writeAttr(item, 'x', '"1200"'))
    const reread = roundTrip('01', original, working)
    const instances = reread.items.filter((item) => item.keyword === 'column' && attrRaw(item, 'id') === '2')
    expect(instances.map(nameOf)).toEqual(['situacao', 'situacao_1', 'situacao_2'])
    expect(attrRaw(named(reread, 'situacao_2'), 'x')).toBe('"1200"')
  })

  it('02 Compute: troca expressão e formato, duplica', () => {
    const original = open('val07_02_compute.srd')
    let working = patchItems(original.tree, [named(original.tree, 'c_total_mais').key], (item) => writeAttr(writeAttr(item, 'expression', '"c_total * 3"'), 'format', '"#,##0.00"'))
    working = duplicateControls(working, [named(working, 'c_dobro').key], minter(), 0, 80)
    const reread = roundTrip('02', original, working)
    expect(attrRaw(named(reread, 'c_total_mais'), 'expression')).toBe('"c_total * 3"')
    expect(reread.items.filter((item) => item.keyword === 'compute')).toHaveLength(4)
  })

  it('03 Formas: raio, cor do traço e posição', () => {
    const original = open('val07_03_formas.srd')
    let working = patchItems(original.tree, [named(original.tree, 'rr_moldura').key], (item) => writeAttr(writeAttr(item, 'ellipsewidth', '"80"'), 'pen.color', '"255"'))
    working = patchItems(working, [named(working, 'oval_marca').key], (item) => writeAttr(item, 'x', '"870"'))
    const reread = roundTrip('03', original, working)
    expect(attrRaw(named(reread, 'rr_moldura'), 'ellipsewidth')).toBe('"80"')
    expect(attrRaw(named(reread, 'oval_marca'), 'x')).toBe('"870"')
    expect(reread.items.filter((item) => ['line', 'rectangle', 'roundrectangle', 'ellipse'].includes(item.keyword))).toHaveLength(5)
  })

  it('04 Bitmap: muda de banda e mantém filename', () => {
    const original = open('val07_04_bitmap.srd')
    const bitmap = named(original.tree, 'p_teste')
    const working = moveToBand(original.tree, new Map([[bitmap.key, { band: 'detail', geometry: readGeometry(bitmap)! }]]))
    const reread = roundTrip('04', original, working)
    expect(attrRaw(named(reread, 'p_teste'), 'band')).toBe('detail')
    expect(attrRaw(named(reread, 'p_teste'), 'filename')).toBe(`"${BITMAP_FILE}"`)
  })

  it('05 Bandas: quatro controles mudam de banda, um de cada vez', () => {
    const original = open('val07_05_bandas.srd')
    expect(declaredBands(original.tree)).toEqual(expect.arrayContaining(['header', 'detail', 'summary', 'footer', 'header.1', 'trailer.1']))
    let working = original.tree
    for (const [name, band] of [['t_titulo', 'detail'], ['r_marca', 'footer'], ['l_rodape', 'summary'], ['t_grupo', 'trailer.1']] as const) {
      const item = named(working, name)
      working = moveToBand(working, new Map([[item.key, { band, geometry: readGeometry(item)! }]]))
    }
    const reread = roundTrip('05', original, working)
    expect(['t_titulo', 'r_marca', 'l_rodape', 't_grupo'].map((name) => attrRaw(named(reread, name), 'band'))).toEqual(['detail', 'footer', 'summary', 'trailer.1'])
  })

  it('06 Combinado: duplica Column, move Compute e cria Rectangle no Footer', () => {
    const original = open('val07_06_combinado.srd')
    const document = adaptTree(original.tree, original.text)
    let working = duplicateControls(original.tree, [named(original.tree, 'situacao_1').key], minter(), 0, 0)
    const compute = named(working, 'c_dobro')
    working = moveToBand(working, new Map([[compute.key, { band: 'summary', geometry: readGeometry(compute)! }]]))
    const pick = pickTemplate(document.elements, 'rectangle')
    if (!pick.ok || pick.source !== 'document') throw new Error('sem modelo')
    working = createControl(working, { templateKey: pick.element.id, band: 'footer', geometry: { kind: 'box', x: 600, y: 8, width: 200, height: 60 }, text: null }, 'novo')
    const reread = roundTrip('06', original, working)
    expect(reread.items.filter((item) => item.keyword === 'column' && attrRaw(item, 'id') === '2').map(nameOf)).toEqual(['situacao', 'situacao_1', 'situacao_2'])
    expect(attrRaw(named(reread, 'c_dobro'), 'band')).toBe('summary')
    expect(reread.items.filter((item) => item.keyword === 'rectangle').map((item) => attrRaw(item, 'band'))).toEqual(['detail', 'footer'])
  })
})
