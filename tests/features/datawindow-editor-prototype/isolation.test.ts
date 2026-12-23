// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DATAWINDOW_EDITOR_PROTOTYPE } from '@/config/prototypes'
import { TOOLS } from '@/config/tools'
import { previewBlocks } from '@/features/datawindow-editor-prototype/model'
import { SCENARIOS } from '@/features/datawindow-editor-prototype/scenarios'

const SRC = path.resolve(import.meta.dirname, '../../../src')

function readSources(folder: string) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map(entry => {
      const full = path.join(entry.parentPath, entry.name)
      return { path: path.relative(SRC, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') }
    })
}

const prototype = readSources(path.join(SRC, 'features/datawindow-editor-prototype'))

describe('prototype isolation', () => {
  it('imports only React, the icons, the shared design system and its own files', () => {
    const allowed = /^(react|lucide-react|@\/(components\/ui|hooks|lib)\/.+|@\/lib\/utils|\.\/.+|\.\.\/(model|object-kinds))$/
    const sources = prototype.flatMap(file =>
      [...file.text.matchAll(/(?:\bfrom|\bimport|\bimport\()\s*['"]([^'"]+)['"]/g)].map(match => match[1]),
    )
    expect(sources.length).toBeGreaterThan(0)
    expect(sources.filter(source => !allowed.test(source))).toEqual([])
  })

  it('never reaches the official editor: no parser, domain, commands, session or io', () => {
    // Redundant with the allow-list above on purpose: this one names what must never be imported.
    const official = /datawindow-editor\/|\/(syntax|domain|commands|session|io|storage|canvas|inspector|panels)(\/|['"])|srd-local-validator/
    const offenders = prototype.filter(file =>
      [...file.text.matchAll(/(?:\bfrom|\bimport|\bimport\()\s*['"]([^'"]+)['"]/g)].some(match => official.test(match[1] + "'")),
    )
    expect(offenders.map(file => file.path)).toEqual([])
    expect(prototype.filter(file => /\b(parse|print)\s*\(/.test(file.text) && /SrdTree|SrdSyntaxError/.test(file.text))).toEqual([])
  })

  it('reads and writes no files', () => {
    const files = /\b(FileReader|showOpenFilePicker|showSaveFilePicker|createObjectURL|type=["']file["']|download=)/
    expect(prototype.filter(file => files.test(file.text)).map(file => file.path)).toEqual([])
  })

  it('has no network, storage or clipboard access', () => {
    const forbidden = /\b(fetch|XMLHttpRequest|WebSocket|sendBeacon|localStorage|sessionStorage|indexedDB|clipboard)\b/
    expect(prototype.filter(file => forbidden.test(file.text)).map(file => file.path)).toEqual([])
  })

  it('is imported only by the router', () => {
    const importers = readSources(SRC).filter(
      file => !prototype.some(own => own.path === file.path) && file.text.includes('features/datawindow-editor-prototype'),
    )
    expect(importers.map(file => file.path)).toEqual(['app/router.tsx'])
  })

  it('does not depend on the development mode', () => {
    const files = ['app/router.tsx', 'components/layout/Header.tsx', 'config/prototypes.ts']
    const texts = [...files.map(file => readFileSync(path.join(SRC, file), 'utf8')), ...prototype.map(file => file.text)]
    expect(texts.filter(text => text.includes('import.meta.env'))).toEqual([])
  })

  it('is not listed as a tool', () => {
    expect(TOOLS.some(tool => tool.path === DATAWINDOW_EDITOR_PROTOTYPE.path)).toBe(false)
    // O editor real (Beta) é a única ferramenta DataWindow em TOOLS; o protótipo fictício nunca.
    expect(TOOLS.filter(tool => /datawindow/i.test(tool.id)).map(tool => tool.id)).toEqual(['datawindow-beta'])
  })
})

describe('scenario catalog', () => {
  it('has the four new scenarios besides the first two', () => {
    expect(SCENARIOS.map(doc => doc.name)).toEqual([
      'dw_demo_pedidos',
      'dw_demo_estoque',
      'dw_demo_ficha',
      'dw_demo_cadastro',
      'dw_demo_vendas',
      'dw_demo_controles',
    ])
    expect(new Set(SCENARIOS.map(doc => doc.name)).size).toBe(SCENARIOS.length)
  })

  it('covers every kind of object and every edit style', () => {
    const objects = SCENARIOS.flatMap(doc => doc.objects)
    expect(new Set(objects.map(o => o.kind))).toEqual(
      new Set(['text', 'column', 'compute', 'button', 'picture', 'line', 'rectangle', 'groupbox']),
    )
    expect(new Set(objects.flatMap(o => (o.kind === 'column' ? [o.editStyle] : [])))).toEqual(
      new Set(['Edit', 'EditMask', 'DropDownListBox', 'DropDownDataWindow', 'CheckBox', 'RadioButtons']),
    )
  })
})

describe.each(SCENARIOS)('demo document $name', doc => {
  it('describes itself for the catalog', () => {
    expect(doc.title).not.toBe('')
    expect(doc.features.length).toBeGreaterThan(0)
  })

  it('keeps group bands together and only in Group documents', () => {
    const kinds = doc.bands.map(band => band.kind)
    const hasGroups = kinds.includes('group-header') || kinds.includes('group-trailer')
    expect(hasGroups).toBe(doc.style === 'Group')
    expect(Boolean(doc.groups)).toBe(hasGroups)
    if (doc.groups) {
      expect(doc.rows).toEqual(doc.groups.flatMap(group => group.rows))
      const shown = previewBlocks(doc).map(block => block.band.kind)
      expect(shown.filter(kind => kind === 'group-header')).toHaveLength(doc.groups.length)
      expect(shown.filter(kind => kind === 'detail')).toHaveLength(doc.rows.length)
    }
  })

  it('has unique identifiers', () => {
    const { objects, bands, layers } = doc
    const ids = [...objects.map(o => o.name), ...bands.map(b => b.id), ...layers.map(l => l.id)]
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('keeps every object inside its band', () => {
    const outside = doc.objects.filter(object => {
      const band = doc.bands.find(b => b.id === object.section)
      return object.x + object.width > doc.width || (band && object.y + object.height > band.height)
    })
    expect(outside).toEqual([])
  })

  it('has a value for every column and computed field', () => {
    const bound = doc.objects.filter(o => o.kind === 'column' || o.kind === 'compute')
    const missing = bound.filter(o => {
      const kind = doc.bands.find(b => b.id === o.section)?.kind
      if (kind === 'detail') return doc.rows.some(row => !row[o.name])
      if (kind === 'group-header' || kind === 'group-trailer') return doc.groups!.some(g => !g.values[o.name])
      return !doc.values[o.name]
    })
    expect(missing.map(o => o.name)).toEqual([])
  })
})
