import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { changeCount, type StructureReport } from '../edit/structure'
import { elementTitle } from '../model/labels'
import type { LabElement } from '../model/types'

interface ChangesPanelProps {
  report: StructureReport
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
 * Comparação entre o documento importado e o de trabalho, calculada das duas árvores (não do
 * histórico): valores trocados, atributos incluídos, controles acrescentados e excluídos. É o
 * que muda no arquivo exportado.
 */
export function ChangesPanel({ report, elementsById, onSelect, onRestore }: ChangesPanelProps) {
  const total = changeCount(report)
  if (total === 0) {
    return <p className="p-4 text-ink-muted">Nenhuma alteração: o documento de trabalho é igual ao arquivo importado.</p>
  }
  const link = (id: string, fallback: string) => {
    const element = elementsById.get(id)
    return element ? (
      <button type="button" onClick={() => onSelect(id)} className="focus-ring rounded font-medium text-accent-ink underline">
        {elementTitle(element)}
      </button>
    ) : (
      <span className="font-medium text-ink">{fallback}</span>
    )
  }
  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink">
          {COUNT.format(total)} {total === 1 ? 'alteração' : 'alterações'} em relação ao original
        </p>
        <Button size="sm" variant="danger" onClick={onRestore}>
          <RotateCcw aria-hidden />
          Restaurar original
        </Button>
      </div>
      <ul className="space-y-2" aria-label="Alterações">
        {report.addedItems.map((item) => (
          <li key={`add:${item.itemKey}`} className="rounded border border-success/40 p-2 text-xs">
            <span className="mr-1 font-medium text-success">Controle novo</span>
            {link(item.itemKey, item.keyword)}
          </li>
        ))}
        {report.removedItems.map((item) => (
          <li key={`del:${item.itemKey}`} className="rounded border border-danger/40 p-2 text-xs">
            <span className="mr-1 font-medium text-danger">Excluído</span>
            <span className="code-text text-ink">
              {item.keyword}
              {item.name ? ` ${item.name}` : ''}
            </span>
          </li>
        ))}
        {report.addedAttrs.map((attr) => (
          <li key={`attr:${attr.itemKey}:${attr.name}`} className="rounded border border-line p-2 text-xs">
            <span className="mr-1 font-medium text-accent-ink">Atributo incluído</span>
            {link(attr.itemKey, attr.keyword)}
            <span className="code-text ml-1 text-ink">
              {attr.name}={clip(attr.raw)}
            </span>
          </li>
        ))}
        {report.values.map((diff) => (
          <li key={`${diff.ref.itemKey}:${diff.ref.attrIndex}`} className="rounded border border-line p-2 text-xs">
            {link(diff.ref.itemKey, diff.keyword)}
            <span className="code-text ml-1 text-ink-muted">{diff.name}</span>
            <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
              <dt className="text-ink-faint">antes</dt>
              <dd className="code-text break-all text-ink-muted line-through decoration-ink-faint">{clip(diff.before)}</dd>
              <dt className="text-ink-faint">depois</dt>
              <dd className="code-text break-all text-ink">{clip(diff.after)}</dd>
            </dl>
          </li>
        ))}
      </ul>
    </div>
  )
}
