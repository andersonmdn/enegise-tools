import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { AttrDiff } from '../edit/tree-edit'
import { elementTitle } from '../model/labels'
import type { LabElement } from '../model/types'

interface ChangesPanelProps {
  diffs: readonly AttrDiff[]
  elementsById: ReadonlyMap<string, LabElement>
  onSelect: (id: string) => void
  onRestore: () => void
}

const COUNT = new Intl.NumberFormat('pt-BR')
/** Valores longos, como expressões, são cortados na tela. */
const LIMIT = 160

function clip(text: string): string {
  return text.length > LIMIT ? `${text.slice(0, LIMIT)}…` : text
}

/**
 * Comparação entre o documento importado e o de trabalho: cada valor de atributo diferente,
 * calculado das duas árvores (não do histórico). É o que muda no arquivo exportado.
 */
export function ChangesPanel({ diffs, elementsById, onSelect, onRestore }: ChangesPanelProps) {
  if (diffs.length === 0) {
    return <p className="p-4 text-ink-muted">Nenhuma alteração: o documento de trabalho é igual ao arquivo importado.</p>
  }
  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink">
          {COUNT.format(diffs.length)} {diffs.length === 1 ? 'valor alterado' : 'valores alterados'} em relação ao original
        </p>
        <Button size="sm" variant="danger" onClick={onRestore}>
          <RotateCcw aria-hidden />
          Restaurar original
        </Button>
      </div>
      <ul className="space-y-2" aria-label="Alterações">
        {diffs.map((diff) => {
          const element = elementsById.get(diff.ref.itemKey)
          return (
            <li key={`${diff.ref.itemKey}:${diff.ref.attrIndex}`} className="rounded border border-line p-2 text-xs">
              <button
                type="button"
                onClick={() => onSelect(diff.ref.itemKey)}
                className="focus-ring rounded font-medium text-accent-ink underline"
              >
                {element ? elementTitle(element) : diff.keyword}
              </button>
              <span className="code-text ml-1 text-ink-muted">{diff.name}</span>
              <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
                <dt className="text-ink-faint">antes</dt>
                <dd className="code-text break-all text-ink-muted line-through decoration-ink-faint">{clip(diff.before)}</dd>
                <dt className="text-ink-faint">depois</dt>
                <dd className="code-text break-all text-ink">{clip(diff.after)}</dd>
              </dl>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
