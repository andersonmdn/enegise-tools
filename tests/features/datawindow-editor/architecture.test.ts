// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { parseSync } from 'vite'
import { describe, expect, it } from 'vitest'

const FEATURE = path.resolve(import.meta.dirname, '../../../src/features/datawindow-editor')

/**
 * Direções de importação do módulo (docs/analysis/dw-designer/04, seção 2).
 * Cada pasta nova precisa de uma entrada aqui; sem ela o teste falha.
 */
const ALLOWED: Record<string, readonly string[]> = {
  syntax: [],
}

/**
 * Único arquivo permitido na raiz: a página, que monta os painéis e os conecta a `io` e
 * `storage` (doc 04, seção 2; IC-06 do plano). Citar uma camada aqui não a declara em ALLOWED.
 */
const ENTRY = 'index.tsx'
const ENTRY_LAYERS = ['panels', 'canvas', 'inspector', 'session', 'io', 'storage']
const ENTRY_PACKAGES = ['react']

/**
 * Só estes arquivos são lidos por `parseSync`. Os demais (CSS, SVG, JSON...) não são JavaScript,
 * mas também precisam estar em uma camada declarada. Um `@import` de CSS não é conferido.
 */
const CODE_FILE = /\.[cm]?[jt]sx?$/i

interface SourceFile {
  path: string // relativo à pasta da ferramenta, com '/'
  text: string
}

interface AstNode {
  type: string
  [field: string]: unknown
}

function isNode(value: unknown): value is AstNode {
  return typeof value === 'object' && value !== null && 'type' in value
}

/**
 * Origem de cada importação, lida da árvore sintática: comentários e textos não confundem.
 * Uma origem calculada, como `import(nome)`, não pode ser conferida e volta como `null`.
 * `forbidden` lista os mecanismos proibidos, que escapariam da conferência de origem.
 */
function analyze({ path: name, text }: SourceFile) {
  const { program, errors } = parseSync(name, text)
  if (errors.length > 0) throw new Error(`${name}: ${errors[0].message}`)

  const imports: (string | null)[] = []
  const forbidden: string[] = []
  const visit = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(visit)
    if (!isNode(value)) return
    if (isImportMetaEnv(value)) return
    const mechanism = forbiddenMechanism(value)
    if (mechanism) forbidden.push(mechanism)
    const source = sourceOf(value)
    if (isNode(source)) imports.push(literalText(source))
    Object.values(value).forEach(visit)
  }
  visit(program)
  return { imports, forbidden }
}

function sourceOf(node: AstNode): unknown {
  switch (node.type) {
    case 'ImportDeclaration':
    case 'ExportNamedDeclaration': // sem `from`, source é null
    case 'ExportAllDeclaration':
    case 'ImportExpression':
    case 'TSImportType':
      return node.source
  }
}

/**
 * Proíbe o nome, não a chamada: assim nenhum apelido chega a existir.
 * - `require`: em qualquer posição, inclusive como nome de propriedade.
 * - `import.meta`: `glob`, `resolve`, `url` e `hot` alcançam outros módulos. Só `env` é aceito.
 */
function forbiddenMechanism(node: AstNode): string | null {
  switch (node.type) {
    case 'Identifier':
      return node.name === 'require' ? 'require' : null
    case 'TSExternalModuleReference': // import x = require('...')
      return 'require'
    case 'MemberExpression': // module['require']
      return node.computed && literalText(node.property as AstNode) === 'require' ? 'require' : null
    case 'MetaProperty': // também representa new.target
      return (node.meta as AstNode).name === 'import' ? 'import.meta' : null
    default:
      return null
  }
}

function isImportMetaEnv(node: AstNode): boolean {
  return (
    node.type === 'MemberExpression' &&
    !node.computed &&
    (node.object as AstNode).type === 'MetaProperty' &&
    (node.property as AstNode).name === 'env'
  )
}

function literalText(node: AstNode): string | null {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value
  if (node.type === 'TemplateLiteral') {
    const quasis = node.quasis as { value: { cooked: string } }[]
    if (quasis.length === 1) return quasis[0].value.cooked
  }
  return null
}

function findViolations(files: readonly SourceFile[]): string[] {
  const violations: string[] = []
  for (const file of files) {
    const isEntry = file.path === ENTRY
    const layer = file.path.includes('/') ? file.path.split('/')[0] : null
    const allowed = isEntry ? ENTRY_LAYERS : layer && ALLOWED[layer]
    if (!allowed) {
      violations.push(`${file.path}: fora das camadas declaradas`)
      continue
    }
    if (!CODE_FILE.test(file.path)) continue
    const { imports, forbidden } = analyze(file)
    violations.push(...forbidden.map((mechanism) => `${file.path}: usa ${mechanism}`))
    for (const source of imports) {
      if (isEntry && source !== null && ENTRY_PACKAGES.includes(source)) continue
      const target = source?.startsWith('.')
        ? path.posix.join(path.posix.dirname(file.path), source).split('/')[0]
        : null
      if (target === null || (target !== layer && !allowed.includes(target))) {
        violations.push(`${file.path}: importa ${source ?? 'origem não literal'}`)
      }
    }
  }
  return violations
}

function readFeature(): SourceFile[] {
  return readdirSync(FEATURE, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const full = path.join(entry.parentPath, entry.name)
      return {
        path: path.relative(FEATURE, full).split(path.sep).join('/'),
        text: readFileSync(full, 'utf8'),
      }
    })
}

describe('arquitetura do editor de DataWindow', () => {
  it('tem a camada syntax', () => {
    expect(existsSync(path.join(FEATURE, 'syntax/index.ts'))).toBe(true)
  })

  it('respeita as direções de importação', () => {
    expect(findViolations(readFeature())).toEqual([])
  })

  it.each([
    ["import { useState } from 'react'"],
    ["import type { X } from 'zustand'"],
    ["import '@/styles/globals.css'"],
    ["export { cn } from '@/lib/utils'"],
    ["import { x } from '../domain/x'"],
    ["import { x } from '../../ado-markdown/types'"],
    ["const x = await import('react')"],
    ["import {\n  a,\n} from 'react'"],
    ["import(/* motivo */ 'react')"],
    ["import(// motivo\n 'react')"],
    ["import /* motivo */ ('react')"],
    ["import { a } from /* motivo */ 'react'"],
    ['import(`react`)'],
    ["type T = import(/* motivo */ 'react').ReactNode"],
    ["import r = require('react')"],
    ["require(/* motivo */ 'react')"],
    ['import(nome)'],
    ['import(`./${nome}`)'],
  ])('detecta importação proibida em syntax: %s', (text) => {
    expect(findViolations([{ path: 'syntax/x.ts', text }])).toHaveLength(1)
  })

  it.each([
    ["import.meta.glob('./*.ts')"],
    ["import.meta.glob('../domain/*.ts', { eager: true })"],
    ["import.meta.glob<string>(['./*.ts', '../io/*.ts'])"],
    ["import.meta.globEager('./*.ts')"],
    ["import.meta['glob']('./*.ts')"],
    ["import.meta?.glob('./*.ts')"],
    ["(import.meta.glob as Function)('./*.ts')"],
    ['const g = import.meta.glob'],
    ['const { glob } = import.meta'],
    ['const meta = import.meta'],
    ["import.meta.resolve('../domain/x')"],
    ["new Worker(new URL('../domain/x.ts', import.meta.url))"],
    ["import.meta.hot?.accept('../domain/x', () => {})"],
  ])('proíbe carregar módulos por import.meta: %s', (text) => {
    expect(findViolations([{ path: 'syntax/x.ts', text }])).toEqual([
      'syntax/x.ts: usa import.meta',
    ])
  })

  it('aceita import.meta.env, que não carrega módulos', () => {
    const text = 'const dev = import.meta.env.DEV'
    expect(findViolations([{ path: 'syntax/x.ts', text }])).toEqual([])
  })

  it.each([
    ["require('./types')"], // proibido mesmo dentro da própria camada
    ["import t = require('./types')"],
    ["const r = require; r('react')"],
    ["let r; r = require; r('react')"],
    ["const r = (require as Function); r('react')"],
    ["(0, require)('react')"],
    ["require.call(null, 'react')"],
    ["require.resolve('react')"],
    ['const o = { require }'],
    ['export { require }'],
    ["module.require('react')"],
    ["module['require']('react')"],
    ['module[`require`]'],
    ['const { require: r } = module'],
  ])('proíbe require, direto ou por outro nome: %s', (text) => {
    const violations = findViolations([{ path: 'syntax/x.ts', text }])
    expect(new Set(violations)).toEqual(new Set(['syntax/x.ts: usa require']))
  })

  it('recusa createRequire pela importação de node:module', () => {
    const text = "import { createRequire as c } from 'node:module'; c(import.meta.env.X)('react')"
    expect(findViolations([{ path: 'syntax/x.ts', text }])).toEqual([
      'syntax/x.ts: importa node:module',
    ])
  })

  it('aceita importação dentro da própria camada', () => {
    const text = "import type { SrdTree } from './types'"
    expect(findViolations([{ path: 'syntax/x.ts', text }])).toEqual([])
  })

  it.each([
    ["// import { x } from 'react'"],
    ["/** Exemplo: import('react') */"],
    ["const s = \"import x from 'react'\""],
    ["// import.meta.glob('../domain/*.ts')"],
    ["/** Exemplo: const r = require; r('react') */"],
    ["const s = \"import.meta.glob('./*.ts')\""],
    ["const s = 'require'"],
    ["const s = `const r = require('react')`"],
    ["const s = /require\\('react'\\)/"],
  ])('ignora o que parece importação em comentário ou texto: %s', (text) => {
    expect(findViolations([{ path: 'syntax/x.ts', text }])).toEqual([])
  })

  it('lê TSX', () => {
    const text = "const a = <p>it's</p>; import(/* motivo */ 'react')"
    expect(findViolations([{ path: 'syntax/x.tsx', text }])).toHaveLength(1)
  })

  it('recusa arquivo que não consegue analisar', () => {
    expect(() => findViolations([{ path: 'syntax/x.ts', text: 'import {' }])).toThrow('syntax/x.ts')
  })

  it.each([
    ['syntax/x.css', '.x { color: red }'],
    ['syntax/x.svg', '<svg><path d="M0 0"/></svg>'],
    ['syntax/x.json', '{ "a": 1 }'],
    ['syntax/LEIAME.md', "Exemplo: import x from 'react'"],
  ])('não lê como código: %s', (name, text) => {
    expect(findViolations([{ path: name, text }])).toEqual([])
  })

  it.each([['ts'], ['tsx'], ['js'], ['jsx'], ['mts'], ['cts'], ['mjs']])(
    'confere as importações de arquivos .%s',
    (extension) => {
      const file = { path: `syntax/x.${extension}`, text: "import 'react'" }
      expect(findViolations([file])).toEqual([`${file.path}: importa react`])
    },
  )

  it('confere arquivos .cjs', () => {
    const file = { path: 'syntax/x.cjs', text: "require('react')" }
    expect(findViolations([file])).toEqual(['syntax/x.cjs: usa require'])
  })

  it('recurso fora das camadas declaradas também é recusado', () => {
    const files = [
      { path: 'estilo.css', text: '' },
      { path: 'nova/icone.svg', text: '' },
    ]
    expect(findViolations(files)).toHaveLength(2)
  })

  it('exige regra para pasta nova e recusa arquivo solto', () => {
    const files = [
      { path: 'canvas/x.ts', text: '' },
      { path: 'solto.tsx', text: '' },
    ]
    expect(findViolations(files)).toHaveLength(2)
  })

  it.each([
    ['panels'],
    ['canvas'],
    ['inspector'],
    ['session'],
    ['io'],
    ['storage'],
  ])('index.tsx da raiz pode importar %s', (layer) => {
    const text = `import { x } from './${layer}'; import { y } from './${layer}/y'`
    expect(findViolations([{ path: 'index.tsx', text }])).toEqual([])
  })

  it('index.tsx da raiz pode importar o React', () => {
    const text = "import { useReducer } from 'react'"
    expect(findViolations([{ path: 'index.tsx', text }])).toEqual([])
  })

  it.each([
    ["import { parse } from './syntax'"],
    ["import { x } from './domain'"],
    ["import { x } from './commands'"],
    ["import { x } from './nova'"],
    ["import { x } from './solto'"],
    ["import { x } from '../ado-markdown/types'"],
    ["import { x } from '@/features/datawindow-editor/syntax'"],
    ["import { create } from 'zustand'"],
    ['import(nome)'],
    ["import.meta.glob('./panels/*.tsx')"],
    ['const r = require'],
  ])('index.tsx da raiz não pode: %s', (text) => {
    expect(findViolations([{ path: 'index.tsx', text }])).toHaveLength(1)
  })

  it.each([
    ['index.ts'],
    ['Index.tsx'],
    ['index.test.tsx'],
    ['types.ts'],
    ['index.tsx/x.ts'],
  ])('continua recusando fora das camadas: %s', (name) => {
    expect(findViolations([{ path: name, text: '' }])).toEqual([
      `${name}: fora das camadas declaradas`,
    ])
  })

  it('a permissão do index.tsx não declara a camada importada', () => {
    const files = [
      { path: 'index.tsx', text: "import { x } from './panels'" },
      { path: 'panels/index.ts', text: '' },
    ]
    expect(findViolations(files)).toEqual(['panels/index.ts: fora das camadas declaradas'])
  })

  it('nenhuma camada importa o index.tsx da raiz', () => {
    const text = "import Page from '../index'; import Same from '..'"
    expect(findViolations([{ path: 'syntax/x.ts', text }])).toHaveLength(2)
  })
})
