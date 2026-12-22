import { elementTitle, hasLimitations } from '../model/labels'
import type { LabDocument, LabElement } from '../model/types'

export interface StatusMessage {
  readonly text: string
  readonly tone: 'success' | 'warning'
}

interface StatusBarProps {
  document: LabDocument
  /** Referência da seleção. */
  selected: LabElement | null
  /** Quantos elementos estão selecionados. */
  count: number
  changes: number
  message: StatusMessage | null
}

const COUNT = new Intl.NumberFormat('pt-BR')

function describe(selected: LabElement | null, count: number): string[] {
  if (!selected) return ['Nenhum elemento selecionado']
  const parts = count > 1 ? [`${COUNT.format(count)} selecionados`, `referência: ${elementTitle(selected)}`] : [elementTitle(selected)]
  const geometry = selected.geometry
  if (geometry?.kind === 'box') parts.push(`X ${geometry.x}`, `Y ${geometry.y}`, `${geometry.width} × ${geometry.height}`)
  if (geometry?.kind === 'line') parts.push(`(${geometry.x1}, ${geometry.y1}) → (${geometry.x2}, ${geometry.y2})`)
  return parts
}

/** Rodapé do protótipo: seleção à esquerda, contagens e avisos de fidelidade à direita. */
export function StatusBar({ document, selected, count, changes, message }: StatusBarProps) {
  const parts = describe(selected, count)
  return (
    <div className="flex h-8 shrink-0 items-center justify-between gap-4 border-t bg-raised px-4 text-xs tabular-nums text-ink-faint">
      <p className="flex min-w-0 gap-3 overflow-hidden whitespace-nowrap">
        {parts.map((part, index) => (
          <span key={index} className={index === 0 ? 'font-medium text-ink-muted' : undefined}>
            {part}
          </span>
        ))}
      </p>
      <p className="flex shrink-0 gap-3">
        <span className={hasLimitations(document) ? 'text-warning' : 'text-success'}>
          {hasLimitations(document) ? 'Documento carregado com limitações' : 'Documento carregado'}
        </span>
        {message && (
          <span role="status" className={message.tone === 'success' ? 'max-w-[32rem] truncate font-medium text-success' : 'max-w-[32rem] truncate font-medium text-warning'} title={message.text}>
            {message.text}
          </span>
        )}
        <span className="hidden lg:inline">{COUNT.format(document.elements.length)} instruções</span>
        <span>{changes === 0 ? 'sem alterações' : `${COUNT.format(changes)} ${changes === 1 ? 'alteração' : 'alterações'}`}</span>
        <span className="hidden md:inline">Unidades convertidas pela referência (V-03 pendente)</span>
      </p>
    </div>
  )
}
