import { findSelected, type DemoDocument } from '../model'
import { OBJECT_KINDS } from '../object-kinds'

interface StatusBarProps {
  doc: DemoDocument
  selectedId: string | null
  isLayout: boolean
}

function describe(doc: DemoDocument, selectedId: string | null): string[] {
  const selected = findSelected(doc, selectedId)
  if (!selected) return ['Nenhum objeto selecionado']
  switch (selected.type) {
    case 'band':
      return [selected.band.name, 'Banda', `${doc.width} × ${selected.band.height} px`]
    case 'layer':
      return [selected.layer.name, 'Camada']
    case 'object': {
      const { name, kind, x, y, width, height } = selected.object
      return [name, OBJECT_KINDS[kind].label, `X ${x}`, `Y ${y}`, `${width} × ${height} px`]
    }
  }
}

export function StatusBar({ doc, selectedId, isLayout }: StatusBarProps) {
  // Short enough for a phone, beside the object count.
  const parts = isLayout
    ? describe(doc, selectedId)
    : [doc.groups ? `${doc.rows.length} registros em ${doc.groups.length} grupos` : `${doc.rows.length} registros no Detail`]
  return (
    <div className="flex h-8 shrink-0 items-center justify-between gap-4 border-t bg-raised px-4 text-xs tabular-nums text-ink-faint">
      <p role="status" className="flex min-w-0 gap-3 overflow-hidden whitespace-nowrap">
        {parts.map((part, index) => (
          <span key={index} className={index === 0 ? 'font-medium text-ink-muted' : undefined}>
            {part}
          </span>
        ))}
      </p>
      <p className="flex shrink-0 gap-3">
        <span>{doc.objects.length} objetos</span>
        <span className="hidden md:inline">Medidas ilustrativas</span>
        <span>Conteúdo fictício</span>
      </p>
    </div>
  )
}
