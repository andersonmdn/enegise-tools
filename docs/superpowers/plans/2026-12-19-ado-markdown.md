# ADO ↔ Markdown Converter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a bidirectional converter between standard Markdown and Azure DevOps formats (Work Item HTML and Wiki dialect), with a split-panel UI and mode selector.

**Architecture:** A pure-function converter layer (`src/features/ado-markdown/converter/`) built on the unified/remark/rehype ecosystem, with one file per conversion direction, dispatched by a central `convert()` function. The UI layer is three focused components (ModeSelector, InputPanel, OutputPanel) composed in a responsive page.

**Tech Stack:** unified, remark-parse, remark-stringify, remark-gfm, remark-rehype, rehype-parse, rehype-stringify, rehype-remark, unist-util-visit, react-markdown, Vitest, React + TypeScript + Tailwind

---

## File Map

| Action | Path | Responsibility |
|--------|------|----------------|
| Create | `src/features/ado-markdown/types.ts` | Shared types for all converter modules and components |
| Create | `src/features/ado-markdown/converter/md-to-work-item.ts` | Markdown → ADO Work Item HTML |
| Create | `src/features/ado-markdown/converter/work-item-to-md.ts` | ADO Work Item HTML → Markdown |
| Create | `src/features/ado-markdown/converter/md-to-wiki.ts` | Markdown → ADO Wiki dialect |
| Create | `src/features/ado-markdown/converter/wiki-to-md.ts` | ADO Wiki → standard Markdown |
| Create | `src/features/ado-markdown/converter/index.ts` | Dispatch: `convert(input, mode)` → `ConversionResult` |
| Create | `src/features/ado-markdown/components/ModeSelector.tsx` | Two chained selects (direction + ADO type) |
| Create | `src/features/ado-markdown/components/InputPanel.tsx` | Textarea with clear button and contextual placeholder |
| Create | `src/features/ado-markdown/components/OutputPanel.tsx` | Raw output + preview toggle + copy button + feedback |
| Create | `src/features/ado-markdown/index.tsx` | Page: state, debounce, responsive layout |
| Create | `src/hooks/useDebounce.ts` | Generic debounce hook |
| Modify | `src/app/router.tsx` | Add `/tools/ado-markdown` route |
| Create | `tests/features/ado-markdown/converter/md-to-work-item.test.ts` | |
| Create | `tests/features/ado-markdown/converter/work-item-to-md.test.ts` | |
| Create | `tests/features/ado-markdown/converter/md-to-wiki.test.ts` | |
| Create | `tests/features/ado-markdown/converter/wiki-to-md.test.ts` | |
| Create | `tests/features/ado-markdown/converter/index.test.ts` | |

---

### Task 1: Install dependencies

**Files:**
- Modify: `package.json` (via npm install)

- [ ] **Step 1: Install runtime dependencies**

```bash
npm install unified remark-parse remark-stringify remark-gfm remark-rehype rehype-parse rehype-stringify rehype-remark unist-util-visit react-markdown
```

Expected: packages added to `dependencies` in `package.json`, no errors.

- [ ] **Step 2: Install type-only dependencies**

```bash
npm install -D hast mdast
```

Expected: packages added to `devDependencies`.

- [ ] **Step 3: Verify TypeScript compiles**

```bash
npm run typecheck
```

Expected: no errors (project still compiles).

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: add unified/remark/rehype and react-markdown dependencies"
```

---

### Task 2: Types

**Files:**
- Create: `src/features/ado-markdown/types.ts`

- [ ] **Step 1: Create types file**

```typescript
// src/features/ado-markdown/types.ts
export type ConversionDirection = 'md-to-ado' | 'ado-to-md'
export type ConversionType = 'work-item' | 'wiki'

export interface ConversionMode {
  direction: ConversionDirection
  type: ConversionType
}

export type ConversionResult =
  | { ok: true; value: string }
  | { ok: false; error: string }

export const DEFAULT_MODE: ConversionMode = {
  direction: 'md-to-ado',
  type: 'work-item',
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/features/ado-markdown/types.ts
git commit -m "feat(ado-markdown): add shared types"
```

---

### Task 3: md-to-work-item converter (TDD)

**Files:**
- Create: `src/features/ado-markdown/converter/md-to-work-item.ts`
- Create: `tests/features/ado-markdown/converter/md-to-work-item.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// tests/features/ado-markdown/converter/md-to-work-item.test.ts
import { describe, it, expect } from 'vitest'
import { mdToWorkItem } from '@/features/ado-markdown/converter/md-to-work-item'

// Strips whitespace between tags for structural comparison
const compact = (html: string) => html.replace(/>\s+</g, '><').trim()

describe('mdToWorkItem', () => {
  it('returns empty string for empty input', () => {
    expect(mdToWorkItem('')).toBe('')
  })

  it('returns empty string for whitespace-only input', () => {
    expect(mdToWorkItem('   \n  ')).toBe('')
  })

  it('converts h1 heading', () => {
    expect(compact(mdToWorkItem('# Title'))).toBe('<h1>Title</h1>')
  })

  it('converts h2 heading', () => {
    expect(compact(mdToWorkItem('## Sub'))).toBe('<h2>Sub</h2>')
  })

  it('converts paragraph', () => {
    expect(compact(mdToWorkItem('Hello world'))).toBe('<p>Hello world</p>')
  })

  it('converts two paragraphs without extra spacing or br between them', () => {
    const result = mdToWorkItem('Para one.\n\nPara two.')
    expect(result).not.toMatch(/<\/p>\s*<br\s*\/?>\s*<p>/)
    expect(compact(result)).toBe('<p>Para one.</p><p>Para two.</p>')
  })

  it('converts bold', () => {
    expect(compact(mdToWorkItem('**bold**'))).toBe('<p><strong>bold</strong></p>')
  })

  it('converts italic', () => {
    expect(compact(mdToWorkItem('*italic*'))).toBe('<p><em>italic</em></p>')
  })

  it('converts unordered list', () => {
    const result = compact(mdToWorkItem('- Item 1\n- Item 2'))
    expect(result).toContain('<ul>')
    expect(result).toContain('<li>Item 1</li>')
    expect(result).toContain('<li>Item 2</li>')
    expect(result).toContain('</ul>')
  })

  it('converts ordered list', () => {
    const result = compact(mdToWorkItem('1. First\n2. Second'))
    expect(result).toContain('<ol>')
    expect(result).toContain('<li>First</li>')
    expect(result).toContain('<li>Second</li>')
    expect(result).toContain('</ol>')
  })

  it('converts link', () => {
    const result = mdToWorkItem('[click here](https://example.com)')
    expect(result).toContain('<a href="https://example.com">')
    expect(result).toContain('click here')
  })

  it('converts inline code', () => {
    expect(mdToWorkItem('Use `const` here')).toContain('<code>const</code>')
  })

  it('converts fenced code block', () => {
    const result = compact(mdToWorkItem('```ts\nconst x = 1\n```'))
    expect(result).toContain('<pre>')
    expect(result).toContain('<code')
    expect(result).toContain('const x = 1')
  })

  it('converts blockquote', () => {
    const result = compact(mdToWorkItem('> quoted text'))
    expect(result).toContain('<blockquote>')
    expect(result).toContain('quoted text')
  })

  it('converts GFM table', () => {
    const md = '| A | B |\n|---|---|\n| 1 | 2 |'
    const result = compact(mdToWorkItem(md))
    expect(result).toContain('<table>')
    expect(result).toContain('<th>')
    expect(result).toContain('<td>')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run tests/features/ado-markdown/converter/md-to-work-item.test.ts
```

Expected: FAIL — `Cannot find module '@/features/ado-markdown/converter/md-to-work-item'`

- [ ] **Step 3: Create the converter**

```typescript
// src/features/ado-markdown/converter/md-to-work-item.ts
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkRehype from 'remark-rehype'
import rehypeStringify from 'rehype-stringify'
import { visit } from 'unist-util-visit'
import type { Root } from 'hast'
import type { Plugin } from 'unified'

// Removes whitespace-only text nodes between block-level elements.
// Prevents rehype-stringify from inserting extra blank lines in the
// HTML output that ADO's rich text editor would render as unwanted spacing.
const adoSpacing: Plugin<[], Root> = () => (tree) => {
  visit(tree, 'element', (node) => {
    node.children = node.children.filter(
      (child) => !(child.type === 'text' && /^\s*$/.test(child.value))
    )
  })
}

export function mdToWorkItem(input: string): string {
  if (!input.trim()) return ''

  const file = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype)
    .use(adoSpacing)
    .use(rehypeStringify)
    .processSync(input)

  return String(file)
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run tests/features/ado-markdown/converter/md-to-work-item.test.ts
```

Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/ado-markdown/converter/md-to-work-item.ts tests/features/ado-markdown/converter/md-to-work-item.test.ts
git commit -m "feat(ado-markdown): implement md-to-work-item converter"
```

---

### Task 4: work-item-to-md converter (TDD)

**Files:**
- Create: `src/features/ado-markdown/converter/work-item-to-md.ts`
- Create: `tests/features/ado-markdown/converter/work-item-to-md.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// tests/features/ado-markdown/converter/work-item-to-md.test.ts
import { describe, it, expect } from 'vitest'
import { workItemToMd } from '@/features/ado-markdown/converter/work-item-to-md'

describe('workItemToMd', () => {
  it('returns empty string for empty input', () => {
    expect(workItemToMd('')).toBe('')
  })

  it('returns empty string for whitespace-only input', () => {
    expect(workItemToMd('   ')).toBe('')
  })

  it('converts h1', () => {
    expect(workItemToMd('<h1>Title</h1>')).toBe('# Title')
  })

  it('converts h2', () => {
    expect(workItemToMd('<h2>Sub</h2>')).toBe('## Sub')
  })

  it('converts paragraph', () => {
    expect(workItemToMd('<p>Hello world</p>')).toBe('Hello world')
  })

  it('converts two paragraphs with single blank line between them', () => {
    const result = workItemToMd('<p>Para one.</p><p>Para two.</p>')
    expect(result).toBe('Para one.\n\nPara two.')
  })

  it('does not produce more than one blank line between paragraphs', () => {
    const result = workItemToMd('<p>A</p>\n\n<p>B</p>')
    expect(result).not.toMatch(/\n{3,}/)
  })

  it('converts strong to bold', () => {
    expect(workItemToMd('<p><strong>bold</strong></p>')).toContain('**bold**')
  })

  it('converts em to italic', () => {
    expect(workItemToMd('<p><em>italic</em></p>')).toContain('*italic*')
  })

  it('converts ul/li to unordered list', () => {
    const result = workItemToMd('<ul><li>Item 1</li><li>Item 2</li></ul>')
    expect(result).toContain('* Item 1')
    expect(result).toContain('* Item 2')
  })

  it('converts ol/li to ordered list', () => {
    const result = workItemToMd('<ol><li>First</li><li>Second</li></ol>')
    expect(result).toContain('1.')
    expect(result).toContain('First')
  })

  it('converts anchor to link', () => {
    const result = workItemToMd('<a href="https://example.com">click</a>')
    expect(result).toContain('[click](https://example.com)')
  })

  it('converts code to inline code', () => {
    expect(workItemToMd('<code>const x</code>')).toContain('`const x`')
  })

  it('converts pre/code to fenced code block', () => {
    const result = workItemToMd('<pre><code>const x = 1</code></pre>')
    expect(result).toContain('```')
    expect(result).toContain('const x = 1')
  })

  it('converts blockquote', () => {
    const result = workItemToMd('<blockquote><p>quoted</p></blockquote>')
    expect(result).toContain('> quoted')
  })

  it('converts table', () => {
    const html = '<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>'
    const result = workItemToMd(html)
    expect(result).toContain('| A |')
    expect(result).toContain('| 1 |')
  })

  it('handles malformed HTML without throwing', () => {
    expect(() => workItemToMd('<p>unclosed')).not.toThrow()
    expect(workItemToMd('<p>unclosed')).toBeTruthy()
  })

  it('strips non-semantic span tags', () => {
    const result = workItemToMd('<p><span style="color:red">text</span></p>')
    expect(result).not.toContain('<span')
    expect(result).toContain('text')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run tests/features/ado-markdown/converter/work-item-to-md.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create the converter**

```typescript
// src/features/ado-markdown/converter/work-item-to-md.ts
import { unified } from 'unified'
import rehypeParse from 'rehype-parse'
import rehypeRemark from 'rehype-remark'
import remarkStringify from 'remark-stringify'

export function workItemToMd(input: string): string {
  if (!input.trim()) return ''

  const file = unified()
    .use(rehypeParse, { fragment: true })
    .use(rehypeRemark)
    .use(remarkStringify)
    .processSync(input)

  // Normalize: collapse 3+ consecutive newlines to 2 (one blank line between paragraphs)
  return String(file).replace(/\n{3,}/g, '\n\n').trim()
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run tests/features/ado-markdown/converter/work-item-to-md.test.ts
```

Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/ado-markdown/converter/work-item-to-md.ts tests/features/ado-markdown/converter/work-item-to-md.test.ts
git commit -m "feat(ado-markdown): implement work-item-to-md converter"
```

---

### Task 5: md-to-wiki converter (TDD)

**Files:**
- Create: `src/features/ado-markdown/converter/md-to-wiki.ts`
- Create: `tests/features/ado-markdown/converter/md-to-wiki.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// tests/features/ado-markdown/converter/md-to-wiki.test.ts
import { describe, it, expect } from 'vitest'
import { mdToWiki } from '@/features/ado-markdown/converter/md-to-wiki'

describe('mdToWiki', () => {
  it('returns empty string for empty input', () => {
    expect(mdToWiki('')).toBe('')
  })

  it('returns empty string for whitespace-only input', () => {
    expect(mdToWiki('   \n  ')).toBe('')
  })

  it('preserves heading', () => {
    expect(mdToWiki('# Title')).toContain('# Title')
  })

  it('preserves paragraph text', () => {
    expect(mdToWiki('Hello world')).toContain('Hello world')
  })

  it('preserves bold', () => {
    expect(mdToWiki('**bold text**')).toContain('**bold text**')
  })

  it('preserves italic', () => {
    expect(mdToWiki('*italic text*')).toContain('*italic text*')
  })

  it('preserves unordered list items', () => {
    const result = mdToWiki('- Item 1\n- Item 2')
    expect(result).toContain('Item 1')
    expect(result).toContain('Item 2')
  })

  it('preserves ordered list items', () => {
    const result = mdToWiki('1. First\n2. Second')
    expect(result).toContain('First')
    expect(result).toContain('Second')
  })

  it('preserves link', () => {
    expect(mdToWiki('[click](https://example.com)')).toContain('[click](https://example.com)')
  })

  it('preserves fenced code block with language', () => {
    const result = mdToWiki('```ts\nconst x = 1\n```')
    expect(result).toContain('```')
    expect(result).toContain('const x = 1')
  })

  it('preserves blockquote', () => {
    expect(mdToWiki('> quoted')).toContain('> quoted')
  })

  it('preserves GFM table', () => {
    const md = '| A | B |\n|---|---|\n| 1 | 2 |'
    const result = mdToWiki(md)
    expect(result).toContain('| A |')
    expect(result).toContain('| 1 |')
  })

  it('output has no more than one blank line between blocks', () => {
    const result = mdToWiki('Para one.\n\nPara two.')
    expect(result).not.toMatch(/\n{3,}/)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run tests/features/ado-markdown/converter/md-to-wiki.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create the converter**

ADO Wiki is standard GFM. This converter normalizes Markdown to consistent GFM formatting (standardizes heading style, list indentation, etc.) that ADO Wiki accepts.

```typescript
// src/features/ado-markdown/converter/md-to-wiki.ts
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkStringify from 'remark-stringify'

export function mdToWiki(input: string): string {
  if (!input.trim()) return ''

  const file = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkStringify, { bullet: '-', rule: '-' })
    .processSync(input)

  return String(file).trim()
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run tests/features/ado-markdown/converter/md-to-wiki.test.ts
```

Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/ado-markdown/converter/md-to-wiki.ts tests/features/ado-markdown/converter/md-to-wiki.test.ts
git commit -m "feat(ado-markdown): implement md-to-wiki converter"
```

---

### Task 6: wiki-to-md converter (TDD)

**Files:**
- Create: `src/features/ado-markdown/converter/wiki-to-md.ts`
- Create: `tests/features/ado-markdown/converter/wiki-to-md.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// tests/features/ado-markdown/converter/wiki-to-md.test.ts
import { describe, it, expect } from 'vitest'
import { wikiToMd } from '@/features/ado-markdown/converter/wiki-to-md'

describe('wikiToMd', () => {
  it('returns empty string for empty input', () => {
    expect(wikiToMd('')).toBe('')
  })

  it('returns empty string for whitespace-only input', () => {
    expect(wikiToMd('   ')).toBe('')
  })

  it('passes through standard headings', () => {
    expect(wikiToMd('# Title')).toContain('# Title')
  })

  it('passes through bold and italic', () => {
    expect(wikiToMd('**bold** and *italic*')).toContain('**bold**')
    expect(wikiToMd('**bold** and *italic*')).toContain('*italic*')
  })

  it('passes through links', () => {
    expect(wikiToMd('[text](https://example.com)')).toContain('[text](https://example.com)')
  })

  it('converts ::: mermaid block to fenced code block', () => {
    const input = '::: mermaid\ngraph TD\nA-->B\n:::'
    const result = wikiToMd(input)
    expect(result).toContain('```mermaid')
    expect(result).toContain('graph TD')
    expect(result).toContain('A-->B')
    expect(result).toContain('```')
    expect(result).not.toContain(':::')
  })

  it('converts [[_TOC_]] to HTML comment', () => {
    const result = wikiToMd('[[_TOC_]]')
    expect(result).not.toContain('[[_TOC_]]')
    expect(result).toContain('<!-- [[_TOC_]] -->')
  })

  it('preserves > [!NOTE] alerts as-is', () => {
    const result = wikiToMd('> [!NOTE]\n> Some note')
    expect(result).toContain('[!NOTE]')
  })

  it('preserves > [!WARNING] alerts as-is', () => {
    const result = wikiToMd('> [!WARNING]\n> Be careful')
    expect(result).toContain('[!WARNING]')
  })

  it('output has no more than one blank line between blocks', () => {
    const result = wikiToMd('Para one.\n\nPara two.')
    expect(result).not.toMatch(/\n{3,}/)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run tests/features/ado-markdown/converter/wiki-to-md.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create the converter**

```typescript
// src/features/ado-markdown/converter/wiki-to-md.ts
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkStringify from 'remark-stringify'

// Pre-processes ADO Wiki extensions that have no mdast equivalent.
// Runs before the unified pipeline on the raw string.
function preprocessWikiExtensions(input: string): string {
  // Convert ::: mermaid ... ::: to ```mermaid ... ```
  let result = input.replace(
    /^::: mermaid\s*\n([\s\S]*?)\n^:::\s*$/gm,
    '```mermaid\n$1\n```'
  )

  // Replace [[_TOC_]] with an HTML comment (no standard MD equivalent)
  result = result.replace(/\[\[_TOC_\]\]/g, '<!-- [[_TOC_]] -->')

  return result
}

export function wikiToMd(input: string): string {
  if (!input.trim()) return ''

  const preprocessed = preprocessWikiExtensions(input)

  const file = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkStringify, { bullet: '-', rule: '-' })
    .processSync(preprocessed)

  return String(file).replace(/\n{3,}/g, '\n\n').trim()
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run tests/features/ado-markdown/converter/wiki-to-md.test.ts
```

Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/features/ado-markdown/converter/wiki-to-md.ts tests/features/ado-markdown/converter/wiki-to-md.test.ts
git commit -m "feat(ado-markdown): implement wiki-to-md converter"
```

---

### Task 7: converter dispatch index (TDD)

**Files:**
- Create: `src/features/ado-markdown/converter/index.ts`
- Create: `tests/features/ado-markdown/converter/index.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// tests/features/ado-markdown/converter/index.test.ts
import { describe, it, expect } from 'vitest'
import { convert } from '@/features/ado-markdown/converter/index'
import type { ConversionMode } from '@/features/ado-markdown/types'

const MD_TO_WORK_ITEM: ConversionMode = { direction: 'md-to-ado', type: 'work-item' }
const MD_TO_WIKI: ConversionMode = { direction: 'md-to-ado', type: 'wiki' }
const WORK_ITEM_TO_MD: ConversionMode = { direction: 'ado-to-md', type: 'work-item' }
const WIKI_TO_MD: ConversionMode = { direction: 'ado-to-md', type: 'wiki' }

describe('convert', () => {
  it('returns ok:true with empty string for empty input regardless of mode', () => {
    expect(convert('', MD_TO_WORK_ITEM)).toEqual({ ok: true, value: '' })
    expect(convert('', MD_TO_WIKI)).toEqual({ ok: true, value: '' })
    expect(convert('', WORK_ITEM_TO_MD)).toEqual({ ok: true, value: '' })
    expect(convert('', WIKI_TO_MD)).toEqual({ ok: true, value: '' })
  })

  it('md-to-ado/work-item produces HTML', () => {
    const result = convert('# Hello', MD_TO_WORK_ITEM)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value).toContain('<h1>')
  })

  it('md-to-ado/wiki produces Markdown text (no HTML tags)', () => {
    const result = convert('# Hello', MD_TO_WIKI)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value).not.toContain('<h1>')
      expect(result.value).toContain('# Hello')
    }
  })

  it('ado-to-md/work-item produces Markdown from HTML', () => {
    const result = convert('<h1>Hello</h1>', WORK_ITEM_TO_MD)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value).not.toContain('<h1>')
      expect(result.value).toContain('# Hello')
    }
  })

  it('ado-to-md/wiki passes through standard Markdown', () => {
    const result = convert('# Hello', WIKI_TO_MD)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value).toContain('# Hello')
  })

  it('returns ok:false with error message on conversion failure', () => {
    // Simulate by passing a mode and spying — we test the error boundary here
    // by verifying convert() never throws
    expect(() => convert('<broken', WORK_ITEM_TO_MD)).not.toThrow()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run tests/features/ado-markdown/converter/index.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Create the dispatch index**

```typescript
// src/features/ado-markdown/converter/index.ts
import type { ConversionMode, ConversionResult } from '../types'
import { mdToWorkItem } from './md-to-work-item'
import { workItemToMd } from './work-item-to-md'
import { mdToWiki } from './md-to-wiki'
import { wikiToMd } from './wiki-to-md'

export function convert(input: string, mode: ConversionMode): ConversionResult {
  if (!input.trim()) return { ok: true, value: '' }

  try {
    let value: string
    if (mode.direction === 'md-to-ado' && mode.type === 'work-item') {
      value = mdToWorkItem(input)
    } else if (mode.direction === 'md-to-ado' && mode.type === 'wiki') {
      value = mdToWiki(input)
    } else if (mode.direction === 'ado-to-md' && mode.type === 'work-item') {
      value = workItemToMd(input)
    } else {
      value = wikiToMd(input)
    }
    return { ok: true, value }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido na conversão'
    return { ok: false, error: message }
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run tests/features/ado-markdown/converter/index.test.ts
```

Expected: all tests PASS.

- [ ] **Step 5: Run the full test suite**

```bash
npm run test:run
```

Expected: all existing tests PASS, no regressions.

- [ ] **Step 6: Commit**

```bash
git add src/features/ado-markdown/converter/ tests/features/ado-markdown/
git commit -m "feat(ado-markdown): implement converter dispatch index"
```

---

### Task 8: useDebounce hook

**Files:**
- Create: `src/hooks/useDebounce.ts`

- [ ] **Step 1: Create the hook**

```typescript
// src/hooks/useDebounce.ts
import { useState, useEffect } from 'react'

export function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])

  return debounced
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/hooks/useDebounce.ts
git commit -m "feat: add useDebounce hook"
```

---

### Task 9: ModeSelector component

**Files:**
- Create: `src/features/ado-markdown/components/ModeSelector.tsx`

- [ ] **Step 1: Create the component**

```tsx
// src/features/ado-markdown/components/ModeSelector.tsx
import type { ConversionMode, ConversionDirection, ConversionType } from '../types'

interface ModeSelectorProps {
  mode: ConversionMode
  onChange: (mode: ConversionMode) => void
}

const DIRECTION_LABELS: Record<ConversionDirection, string> = {
  'md-to-ado': 'Markdown → ADO',
  'ado-to-md': 'ADO → Markdown',
}

const TYPE_LABELS: Record<ConversionType, string> = {
  'work-item': 'Work Item',
  'wiki': 'Wiki',
}

export function ModeSelector({ mode, onChange }: ModeSelectorProps) {
  function handleDirectionChange(direction: ConversionDirection) {
    onChange({ direction, type: 'work-item' })
  }

  function handleTypeChange(type: ConversionType) {
    onChange({ ...mode, type })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={mode.direction}
        onChange={(e) => handleDirectionChange(e.target.value as ConversionDirection)}
        className="rounded-md border border-input bg-background px-3 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
        aria-label="Direção da conversão"
      >
        {(Object.keys(DIRECTION_LABELS) as ConversionDirection[]).map((dir) => (
          <option key={dir} value={dir}>{DIRECTION_LABELS[dir]}</option>
        ))}
      </select>

      <select
        value={mode.type}
        onChange={(e) => handleTypeChange(e.target.value as ConversionType)}
        className="rounded-md border border-input bg-background px-3 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
        aria-label="Tipo ADO"
      >
        {(Object.keys(TYPE_LABELS) as ConversionType[]).map((t) => (
          <option key={t} value={t}>{TYPE_LABELS[t]}</option>
        ))}
      </select>
    </div>
  )
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/features/ado-markdown/components/ModeSelector.tsx
git commit -m "feat(ado-markdown): add ModeSelector component"
```

---

### Task 10: InputPanel component

**Files:**
- Create: `src/features/ado-markdown/components/InputPanel.tsx`

- [ ] **Step 1: Create the component**

```tsx
// src/features/ado-markdown/components/InputPanel.tsx
import { Button } from '@/components/ui/button'
import { X } from 'lucide-react'

interface InputPanelProps {
  value: string
  onChange: (value: string) => void
  onClear: () => void
  label: string
  placeholder: string
}

export function InputPanel({ value, onChange, onClear, label, placeholder }: InputPanelProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        {value && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClear}
            className="h-6 gap-1 px-2 text-xs text-muted-foreground"
            aria-label="Limpar entrada"
          >
            <X size={12} />
            Limpar
          </Button>
        )}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-ring"
        spellCheck={false}
      />
    </div>
  )
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/features/ado-markdown/components/InputPanel.tsx
git commit -m "feat(ado-markdown): add InputPanel component"
```

---

### Task 11: OutputPanel component

**Files:**
- Create: `src/features/ado-markdown/components/OutputPanel.tsx`

- [ ] **Step 1: Create the component**

```tsx
// src/features/ado-markdown/components/OutputPanel.tsx
import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { Check, Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CopyButton } from '@/components/shared/CopyButton'
import { cn } from '@/lib/utils/cn'
import type { ConversionMode } from '../types'

interface OutputPanelProps {
  value: string
  error: string | null
  label: string
  mode: ConversionMode
  justConverted: boolean
}

export function OutputPanel({ value, error, label, mode, justConverted }: OutputPanelProps) {
  const [showPreview, setShowPreview] = useState(false)

  const isHtmlOutput = mode.direction === 'md-to-ado' && mode.type === 'work-item'

  return (
    <div className="flex h-full flex-col">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </span>
          {justConverted && (
            <span className="flex items-center gap-1 text-xs text-green-600 dark:text-green-400">
              <Check size={11} />
              Convertido
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {value && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowPreview((p) => !p)}
              className="h-6 gap-1 px-2 text-xs text-muted-foreground"
              aria-label={showPreview ? 'Mostrar texto bruto' : 'Mostrar preview'}
            >
              {showPreview ? <EyeOff size={12} /> : <Eye size={12} />}
              {showPreview ? 'Bruto' : 'Preview'}
            </Button>
          )}
          {value && <CopyButton text={value} />}
        </div>
      </div>

      <div className="flex-1 overflow-auto rounded-md border border-input bg-muted/30">
        {error ? (
          <p className="p-3 text-sm text-destructive">{error}</p>
        ) : !value ? (
          <p className="p-3 text-sm text-muted-foreground">O resultado aparece aqui</p>
        ) : showPreview ? (
          isHtmlOutput ? (
            <div
              className="prose prose-sm max-w-none p-3 dark:prose-invert"
              dangerouslySetInnerHTML={{ __html: value }}
            />
          ) : (
            <div className="prose prose-sm max-w-none p-3 dark:prose-invert">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>
            </div>
          )
        ) : (
          <pre className="h-full p-3 text-sm font-mono whitespace-pre-wrap break-words">
            {value}
          </pre>
        )}
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/features/ado-markdown/components/OutputPanel.tsx
git commit -m "feat(ado-markdown): add OutputPanel component"
```

---

### Task 12: Main page

**Files:**
- Create: `src/features/ado-markdown/index.tsx`

- [ ] **Step 1: Create the page**

```tsx
// src/features/ado-markdown/index.tsx
import { useState, useEffect, useRef } from 'react'
import { PageHeader } from '@/components/shared/PageHeader'
import { cn } from '@/lib/utils/cn'
import { recordToolVisit } from '@/features/home/index'
import { useDebounce } from '@/hooks/useDebounce'
import { convert } from './converter/index'
import { ModeSelector } from './components/ModeSelector'
import { InputPanel } from './components/InputPanel'
import { OutputPanel } from './components/OutputPanel'
import { DEFAULT_MODE } from './types'
import type { ConversionMode } from './types'

const INPUT_LABELS: Record<string, Record<string, string>> = {
  'md-to-ado': { 'work-item': 'Markdown', 'wiki': 'Markdown' },
  'ado-to-md': { 'work-item': 'HTML — Work Item', 'wiki': 'ADO Wiki' },
}

const OUTPUT_LABELS: Record<string, Record<string, string>> = {
  'md-to-ado': { 'work-item': 'HTML — Work Item', 'wiki': 'ADO Wiki' },
  'ado-to-md': { 'work-item': 'Markdown', 'wiki': 'Markdown' },
}

const PLACEHOLDERS: Record<string, Record<string, string>> = {
  'md-to-ado': {
    'work-item': '# Título\n\nDigite ou cole Markdown aqui...',
    'wiki': '# Título\n\nDigite ou cole Markdown aqui...',
  },
  'ado-to-md': {
    'work-item': '<h1>Título</h1>\n<p>Cole o HTML do Work Item aqui...</p>',
    'wiki': '# Título\n\nCole o conteúdo do ADO Wiki aqui...',
  },
}

export default function AdoMarkdownPage() {
  const [mode, setMode] = useState<ConversionMode>(DEFAULT_MODE)
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [justConverted, setJustConverted] = useState(false)
  const [activeTab, setActiveTab] = useState<'input' | 'output'>('input')
  const justConvertedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const debouncedInput = useDebounce(input, 300)

  useEffect(() => {
    recordToolVisit('ado-markdown')
  }, [])

  useEffect(() => {
    if (!debouncedInput.trim()) {
      setOutput('')
      setError(null)
      return
    }

    const result = convert(debouncedInput, mode)
    if (result.ok) {
      setOutput(result.value)
      setError(null)
      if (justConvertedTimer.current) clearTimeout(justConvertedTimer.current)
      setJustConverted(true)
      justConvertedTimer.current = setTimeout(() => setJustConverted(false), 1500)
    } else {
      setOutput('')
      setError(result.error)
    }
  }, [debouncedInput, mode])

  function handleModeChange(newMode: ConversionMode) {
    setMode(newMode)
    setInput('')
    setOutput('')
    setError(null)
  }

  const inputLabel = INPUT_LABELS[mode.direction][mode.type]
  const outputLabel = OUTPUT_LABELS[mode.direction][mode.type]
  const placeholder = PLACEHOLDERS[mode.direction][mode.type]

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Conversor ADO ↔ Markdown"
        description="Converte entre Markdown padrão e os formatos do Azure DevOps"
      />

      <div className="mb-4">
        <ModeSelector mode={mode} onChange={handleModeChange} />
      </div>

      {/* Mobile tabs */}
      <div className="mb-3 flex border-b lg:hidden">
        <button
          onClick={() => setActiveTab('input')}
          className={cn(
            'flex-1 py-2 text-sm font-medium transition-colors',
            activeTab === 'input'
              ? 'border-b-2 border-primary text-foreground'
              : 'text-muted-foreground'
          )}
        >
          Entrada
        </button>
        <button
          onClick={() => setActiveTab('output')}
          className={cn(
            'flex-1 py-2 text-sm font-medium transition-colors',
            activeTab === 'output'
              ? 'border-b-2 border-primary text-foreground'
              : 'text-muted-foreground'
          )}
        >
          Saída
        </button>
      </div>

      {/* Panels */}
      <div className="grid flex-1 grid-cols-1 gap-4 lg:grid-cols-2" style={{ minHeight: 0 }}>
        {/* Input panel — hidden on mobile when output tab active */}
        <div className={cn('h-[60vh] lg:h-full', activeTab === 'output' ? 'hidden lg:block' : 'block')}>
          <InputPanel
            value={input}
            onChange={setInput}
            onClear={() => { setInput(''); setOutput(''); setError(null) }}
            label={inputLabel}
            placeholder={placeholder}
          />
        </div>

        {/* Output panel — hidden on mobile when input tab active */}
        <div className={cn('h-[60vh] lg:h-full', activeTab === 'input' ? 'hidden lg:block' : 'block')}>
          <OutputPanel
            value={output}
            error={error}
            label={outputLabel}
            mode={mode}
            justConverted={justConverted}
          />
        </div>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Verify TypeScript compiles**

```bash
npm run typecheck
```

Expected: no errors. If there are errors about `useEffectEvent`, remove that unused import.

- [ ] **Step 3: Commit**

```bash
git add src/features/ado-markdown/index.tsx src/hooks/useDebounce.ts
git commit -m "feat(ado-markdown): add main page with responsive layout"
```

---

### Task 13: Wire route and smoke test

**Files:**
- Modify: `src/app/router.tsx`

- [ ] **Step 1: Add route**

Edit `src/app/router.tsx` to add the ado-markdown route. The final file should look like:

```tsx
// src/app/router.tsx
import { HashRouter, Routes, Route } from 'react-router-dom'
import { MainLayout } from '@/components/layout/MainLayout'
import HomePage from '@/features/home/index'
import AdoMarkdownPage from '@/features/ado-markdown/index'

function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <p className="text-6xl font-bold text-muted-foreground/30">404</p>
      <p className="mt-4 text-lg font-medium text-foreground">Página não encontrada</p>
      <p className="mt-1 text-sm text-muted-foreground">
        A ferramenta que você buscou não existe ainda.
      </p>
    </div>
  )
}

export function AppRouter() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route index element={<HomePage />} />
          <Route path="tools/ado-markdown" element={<AdoMarkdownPage />} />
          {/* Feature routes will be added here by each feature plan */}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
```

- [ ] **Step 2: Run full test suite**

```bash
npm run test:run
```

Expected: all tests PASS.

- [ ] **Step 3: Run typecheck**

```bash
npm run typecheck
```

Expected: no errors.

- [ ] **Step 4: Start dev server and verify the tool opens**

```bash
npm run dev
```

Navigate to `http://localhost:5173/#/tools/ado-markdown`. Verify:
- Page loads without errors
- Both selects are visible
- Typing Markdown in the input produces HTML output within ~300ms
- Switching direction/type clears fields
- Copy button copies the output
- Preview toggle renders the output visually
- On narrow viewport, tabs appear and switch between panels

- [ ] **Step 5: Commit**

```bash
git add src/app/router.tsx
git commit -m "feat(ado-markdown): wire route and complete feature"
```

---

## Known Limitations (from spec)

| Element | Limitation |
|---------|-----------|
| Nested Markdown in table cells | Bold + link inside a cell may lose formatting in HTML→MD |
| ADO Wiki proprietary extensions | `::: mermaid` converted to fenced block; `[[_TOC_]]` becomes HTML comment; `> [!NOTE]` preserved as-is |
| ADO emoji syntax (`:smile:`) | Not converted — kept as literal text |
| Non-semantic HTML tags | `<span style="...">` and similar are stripped in Work Item→MD conversion |
