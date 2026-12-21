// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { DATAWINDOW_EDITOR_PROTOTYPE } from '@/config/prototypes'
import { TOOLS } from '@/config/tools'
import { DEMO_DOCUMENT } from '@/features/datawindow-editor-prototype/demo-document'
import { DEMO_FREEFORM } from '@/features/datawindow-editor-prototype/demo-freeform'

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
    expect(TOOLS.some(tool => /datawindow/i.test(tool.id))).toBe(false)
  })
})

describe.each([DEMO_DOCUMENT, DEMO_FREEFORM])('demo document $name', doc => {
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
    const missing = bound.filter(o =>
      o.section === 'detail' ? doc.rows.some(row => !row[o.name]) : !doc.values[o.name],
    )
    expect(missing.map(o => o.name)).toEqual([])
  })
})
