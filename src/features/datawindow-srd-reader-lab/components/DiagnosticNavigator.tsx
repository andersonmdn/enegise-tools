import { ChevronLeft, ChevronRight, List } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { LabDiagnostic } from '../model/types'

interface DiagnosticNavigatorProps {
  active: LabDiagnostic
  /** Só os diagnósticos ligados a um elemento: os gerais não têm para onde navegar. */
  linked: readonly LabDiagnostic[]
  onShow: (diagnostic: LabDiagnostic) => void
  onList: () => void
}

const COUNT = new Intl.NumberFormat('pt-BR')

/** Percorre os diagnósticos ligados a elementos, selecionando cada um. */
export function DiagnosticNavigator({ active, linked, onShow, onList }: DiagnosticNavigatorProps) {
  const position = linked.findIndex((diagnostic) => diagnostic.id === active.id)
  const previous = position > 0 ? linked[position - 1] : null
  const next = position >= 0 && position < linked.length - 1 ? linked[position + 1] : null

  return (
    <section aria-label="Navegação por diagnóstico" className="border-b bg-raised p-3">
      <p className="text-xs text-ink-faint">
        Diagnóstico {COUNT.format(position + 1)} de {COUNT.format(linked.length)} com elemento associado
      </p>
      <p className="mt-0.5 break-words text-sm text-ink">{active.message}</p>
      <div className="mt-2 flex flex-wrap gap-1">
        <Button size="sm" variant="ghost" disabled={!previous} onClick={() => previous && onShow(previous)}>
          <ChevronLeft aria-hidden />
          Anterior
        </Button>
        <Button size="sm" variant="ghost" disabled={!next} onClick={() => next && onShow(next)}>
          Próximo
          <ChevronRight aria-hidden />
        </Button>
        <Button size="sm" variant="ghost" onClick={onList}>
          <List aria-hidden />
          Lista de diagnósticos
        </Button>
      </div>
    </section>
  )
}
