import { print, type SrdTree } from '@/features/datawindow-editor/syntax'
import { familyConflict, replaceEditFamily, SpecError, writeTableColumnAttr } from '../edit/column-spec'
import { isInsertable } from '../edit/properties'
import { compareTrees, nameOf, patchItems, removeAttr, StructureError, writeAttr } from '../edit/structure'
import { adaptTree } from '../model/adapt'
import { analyze, isSafe, type Decisions, type Finding, type PlannedChange } from './analyze'
import type { StandardsProfile } from './profile'

/**
 * Aplicador dos padrões: alterações planejadas → uma única operação do editor. Usa só as operações
 * de edição existentes (`writeAttr`, `patchItems`) e as da especificação de Column. Tudo ou nada:
 * qualquer recusa desfaz a operação inteira, e o resultado precisa passar pela mesma conferência
 * da exportação (`compareTrees`) antes de ser aceito.
 */

function controlNames(tree: SrdTree, itemKey: string): string[] {
  const item = tree.items.find((candidate) => candidate.key === itemKey)
  if (!item) throw new StructureError('elemento inexistente no documento')
  return item.body.kind === 'attrs' ? item.body.attrs.map((attr) => attr.name) : []
}

function applyOne(tree: SrdTree, change: PlannedChange, mint: () => string, original: SrdTree): SrdTree {
  switch (change.kind) {
    case 'control': {
      const names = controlNames(tree, change.itemKey)
      const exists = names.some((name) => name.toLowerCase() === change.name.toLowerCase())
      if (!exists) {
        const keyword = tree.items.find((item) => item.key === change.itemKey)!.keyword
        if (!isInsertable(keyword, change.name)) throw new StructureError(`${change.name} não pode ser incluído em ${keyword}`)
        const conflict = familyConflict(names, change.name)
        if (conflict) throw new StructureError(conflict)
      }
      return patchItems(tree, [change.itemKey], (item) => writeAttr(item, change.name, change.raw, { allowInsert: true }))
    }
    case 'table':
      return writeTableColumnAttr(tree, change.fieldIndex, change.name, change.raw)
    case 'style': {
      // Column do arquivo: identidade nova (exclusão + inclusão). Column criada nesta sessão: a mesma.
      const fromOriginal = original.items.some((item) => item.key === change.itemKey)
      return replaceEditFamily(tree, change.itemKey, change.family, change.values, fromOriginal ? mint() : change.itemKey)
    }
  }
}

/**
 * Alterações sem repetição (Columns repetidas do mesmo campo planejam o mesmo `table(...)`), na
 * ordem: valores e inclusões primeiro; trocas de estilo por último (recriam a instrução).
 */
export function ordered(changes: readonly PlannedChange[]): PlannedChange[] {
  const seen = new Set<string>()
  const unique = changes.filter((change) => {
    const id = change.kind === 'table' ? `t:${change.fieldIndex}:${change.name}` : change.kind === 'control' ? `c:${change.itemKey}:${change.name.toLowerCase()}` : `s:${change.itemKey}`
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
  return [...unique.filter((change) => change.kind !== 'style'), ...unique.filter((change) => change.kind === 'style')]
}

/**
 * Aplica as alterações à árvore e confere o resultado contra a original, como a exportação. Lança
 * `StructureError` com o motivo; nunca devolve uma árvore aplicada pela metade.
 */
export function applyChanges(tree: SrdTree, changes: readonly PlannedChange[], mint: () => string, original: SrdTree): SrdTree {
  let next = tree
  try {
    for (const change of ordered(changes)) next = applyOne(next, change, mint, original)
  } catch (error) {
    if (error instanceof StructureError) throw error
    if (error instanceof SpecError) throw new StructureError(error.message)
    throw new StructureError('alteração recusada')
  }
  const comparison = compareTrees(original, next)
  if (!comparison.ok) throw new StructureError(`a alteração não passaria na conferência da exportação (${comparison.reason})`)
  return next
}

/**
 * A alteração isolada seria aceita agora? Motivo quando não. Não altera nada. Valores e inclusões
 * já foram conferidos pelo analisador (atributo, família, forma do valor): basta executá-los. A
 * troca de estilo, que exclui e inclui uma instrução, passa também pela conferência da exportação.
 * A aplicação (`applyChanges`) confere sempre o resultado inteiro.
 */
export function checkChange(tree: SrdTree, change: PlannedChange, original: SrdTree): string | null {
  let key = 0
  try {
    const next = applyOne(tree, change, () => `probe${key++}`, original)
    if (change.kind === 'style') {
      const comparison = compareTrees(original, next)
      if (!comparison.ok) return `a alteração não passaria na conferência da exportação (${comparison.reason})`
    }
    return null
  } catch (error) {
    return error instanceof StructureError || error instanceof SpecError ? error.message : 'alteração recusada'
  }
}

/** Constatações com a conferência prévia: divergências cuja alteração seria recusada ficam bloqueadas. */
export function withPreflight(findings: readonly Finding[], tree: SrdTree, original: SrdTree): Finding[] {
  return findings.map((item) => {
    if (item.status !== 'divergente' || !item.change || item.blocked) return item
    const problem = checkChange(tree, item.change, original)
    return problem ? { ...item, change: null, blocked: problem } : item
  })
}

/** Rótulo do histórico para a aplicação em lote. */
export function batchLabel(count: number, subject: string | null): string {
  return subject ? `Aplicar padrão à Column ${subject} (${count} ${count === 1 ? 'alteração' : 'alterações'})` : `Aplicar padrões (${count} ${count === 1 ? 'alteração' : 'alterações'})`
}

/** Atributos que a cópia do modelo traz de outro campo e que não valem para o campo novo. */
const INHERITED = /^(tag|format|(edit|editmask|ddlb|dddw)\.(required|limit))$/i

/**
 * Column recém-criada (`key`) nasce com o padrão: os atributos herdados do modelo que descrevem
 * outro campo (TAG, formato, Required, limite) saem; depois a Column é analisada sozinha com o
 * perfil e as informações do campo, e as alterações seguras entram, na mesma operação da inserção.
 * O que depende de informação ausente fica pendente na aba Padrões.
 */
export function standardizeNewColumn(tree: SrdTree, key: string, profile: StandardsProfile, decisions: Decisions, original: SrdTree, mint: () => string): SrdTree {
  const created = tree.items.find((candidate) => candidate.key === key)
  const name = created ? nameOf(created) : null
  if (!created || created.keyword.toLowerCase() !== 'column' || !name || created.body.kind !== 'attrs') throw new StructureError('Column nova não encontrada')
  if (original.items.some((item) => item.key === key)) throw new StructureError('só uma Column criada nesta sessão é padronizada na inserção')
  const inherited = created.body.attrs.filter((attr) => INHERITED.test(attr.name)).map((attr) => attr.name)
  const cleaned = patchItems(tree, [key], (item) => inherited.reduce((current, attrName) => removeAttr(current, attrName), item))
  const report = analyze({ document: adaptTree(cleaned, print(cleaned)), tree: cleaned, profile, decisions, onlyColumn: name })
  const findings = report.columns.flatMap((column) => column.findings)
  const safe = withPreflight(findings, cleaned, original).filter(isSafe)
  return safe.length === 0 ? cleaned : applyChanges(cleaned, safe.map((finding) => finding.change!), mint, original)
}
