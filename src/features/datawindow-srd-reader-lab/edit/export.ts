import { parse, print, type SrdTree } from '@/features/datawindow-editor/syntax'
import { adaptTree } from '../model/adapt'
import { countLineEndings, decodeSrdBytes, type LineEndings, type SrdEncoding } from '../read/decode'
import { changeCount, compareTrees, expectedText, type StructureReport } from './structure'
import type { AttrDiff } from './tree-edit'

/**
 * Exportação experimental: árvore de trabalho → texto → bytes, com conferências antes de
 * entregar qualquer arquivo. Não é a camada `io` nem F1-06/F1-07, e não comprova aceitação pelo
 * PowerBuilder (V-01 pendente).
 */

export interface OriginalSource {
  /** Texto decodificado, sem BOM. */
  readonly text: string
  readonly tree: SrdTree
  readonly encoding: SrdEncoding
  readonly bom: boolean
  readonly lineEndings: LineEndings
}

export interface ExportReport {
  /** Valores trocados em atributos que já existiam. */
  readonly diffs: readonly AttrDiff[]
  /** Todas as alterações: valores, atributos incluídos, controles removidos e acrescentados. */
  readonly structure: StructureReport
  readonly changes: number
  readonly encoding: SrdEncoding
  readonly bom: boolean
  readonly lineEndings: LineEndings
  readonly originalBytes: number
  readonly bytes: number
}

export type ExportResult =
  | { readonly ok: true; readonly bytes: Uint8Array; readonly report: ExportReport }
  | { readonly ok: false; readonly reason: string }

const BOMS: Record<SrdEncoding, readonly number[]> = {
  'utf-8': [0xef, 0xbb, 0xbf],
  'utf-16le': [0xff, 0xfe],
  'utf-16be': [0xfe, 0xff],
}

/** Texto → bytes na codificação indicada, com ou sem BOM. Não normaliza nada. */
export function encodeSrdText(text: string, encoding: SrdEncoding, bom: boolean): Uint8Array {
  const prefix = bom ? BOMS[encoding] : []
  let body: Uint8Array
  if (encoding === 'utf-8') body = new TextEncoder().encode(text)
  else {
    body = new Uint8Array(text.length * 2)
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i)
      const [first, second] = encoding === 'utf-16le' ? [code & 0xff, code >> 8] : [code >> 8, code & 0xff]
      body[i * 2] = first
      body[i * 2 + 1] = second
    }
  }
  const out = new Uint8Array(prefix.length + body.length)
  out.set(prefix)
  out.set(body, prefix.length)
  return out
}

/**
 * Serializa e confere. Só devolve bytes se:
 * 1. a árvore de trabalho difere da original só pelo que o laboratório sabe fazer: valores
 *    trocados, atributos do catálogo acrescentados ao fim, controles removidos ou acrescentados
 *    (com nome único), sem mudar a ordem das instruções existentes (`compareTrees`);
 * 2. o texto serializado é igual ao texto esperado, montado a partir do texto original com
 *    exatamente essas alterações (conferência feita sobre o texto, independente de `print`);
 * 3. o parser lê o texto de novo, a árvore relida reimprime idêntica e tem as mesmas instruções;
 * 4. os bytes decodificam de volta no mesmo texto, com a mesma codificação e o mesmo BOM;
 * 5. os finais de linha continuam os do original;
 * 6. o laboratório consegue montar o modelo do arquivo relido.
 */
export function prepareExport(original: OriginalSource, working: SrdTree): ExportResult {
  try {
    const comparison = compareTrees(original.tree, working)
    if (!comparison.ok) return fail(`a estrutura mudou de forma não suportada (${comparison.reason})`)
    const structure = comparison.report

    const text = print(working)
    if (expectedText(original.text, original.tree, working, structure) !== text) {
      return fail('o texto serializado difere do original fora das alterações feitas')
    }

    const reread = parse(text)
    if (print(reread) !== text) return fail('o texto relido pelo parser não se reconstrói idêntico')
    if (!sameItems(reread, working)) return fail('o arquivo relido não contém as alterações esperadas')

    const lineEndings = countLineEndings(text)
    if (lineEndings.kind !== original.lineEndings.kind) {
      return fail('os finais de linha mudariam em relação ao original')
    }

    const bytes = encodeSrdText(text, original.encoding, original.bom)
    const decoded = decodeSrdBytes(bytes)
    if (!decoded.ok || decoded.text !== text || decoded.encoding !== original.encoding || decoded.bom !== original.bom) {
      return fail('o conteúdo não pode ser codificado de volta sem perda (caractere inválido para a codificação)')
    }

    adaptTree(reread, text)
    const originalBytes = encodeSrdText(original.text, original.encoding, original.bom).length
    return {
      ok: true,
      bytes,
      report: { diffs: structure.values, structure, changes: changeCount(structure), encoding: original.encoding, bom: original.bom, lineEndings, originalBytes, bytes: bytes.length },
    }
  } catch {
    return fail('a serialização falhou; nenhum arquivo foi gerado')
  }
}

/** Mesmas instruções, na mesma ordem, com o mesmo texto: as identidades do parser são novas. */
function sameItems(a: SrdTree, b: SrdTree): boolean {
  return a.items.length === b.items.length && a.items.every((item, index) => print({ items: [item], tail: '' }) === print({ items: [b.items[index]], tail: '' }))
}

function fail(reason: string): ExportResult {
  return { ok: false, reason }
}

/** `dw_exemplo.srd` → `dw_exemplo_editado.srd`. */
export function suggestExportName(originalName: string): string {
  const base = originalName.replace(/\.srd$/i, '')
  return `${base}_editado.srd`
}

export type NameCheck = { readonly ok: true; readonly name: string } | { readonly ok: false; readonly reason: string }

/** Nome do novo arquivo: com `.srd`, sem caracteres proibidos e diferente do original. */
export function checkExportName(input: string, originalName: string): NameCheck {
  let name = input.trim()
  if (name === '') return { ok: false, reason: 'informe o nome do arquivo' }
  if (/[\\/:*?"<>|]/.test(name) || [...name].some((char) => char.charCodeAt(0) < 0x20)) {
    return { ok: false, reason: 'o nome não pode ter \\ / : * ? " < > | nem caracteres de controle' }
  }
  if (!/\.srd$/i.test(name)) name = `${name}.srd`
  if (name.toLowerCase() === originalName.toLowerCase()) {
    return { ok: false, reason: 'escolha um nome diferente do arquivo original: a exportação gera um arquivo novo' }
  }
  return { ok: true, name }
}
