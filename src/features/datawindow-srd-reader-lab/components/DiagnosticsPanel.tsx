import { useEffect, useRef } from 'react'
import { AlertTriangle, Info, OctagonX } from 'lucide-react'
import { cn } from '@/lib/utils'
import { DIAGNOSTIC_LABELS, elementTitle } from '../model/labels'
import type { DiagnosticCategory, LabDiagnostic, LabElement } from '../model/types'

interface DiagnosticsPanelProps {
  diagnostics: readonly LabDiagnostic[]
  elementsById: ReadonlyMap<string, LabElement>
  /** Diagnóstico que levou à seleção atual, destacado na lista. */
  activeId: string | null
  onShow: (diagnostic: LabDiagnostic) => void
}

const ORDER: readonly DiagnosticCategory[] = ['read', 'encoding', 'syntax', 'parser-limit', 'visual-limit', 'lab-limit']

const EXPLANATIONS: Record<DiagnosticCategory, string> = {
  read: 'O navegador não entregou os bytes do arquivo.',
  encoding: 'Os bytes não formam texto numa codificação suportada.',
  syntax: 'O parser recusou o texto.',
  'parser-limit': 'Forma conhecida que a gramática atual ainda não aceita.',
  'visual-limit': 'O parser leu, mas a visualização não desenha ou desenha só em parte.',
  'lab-limit': 'Observações sobre o que o laboratório ainda não interpreta.',
}

const COUNT = new Intl.NumberFormat('pt-BR')

export function DiagnosticsPanel({ diagnostics, elementsById, activeId, onShow }: DiagnosticsPanelProps) {
  const listRef = useRef<HTMLDivElement>(null)
  // Ao voltar para a lista, o diagnóstico em que se estava continua à vista.
  useEffect(() => {
    if (activeId) listRef.current?.querySelector(`[data-diagnostic-id="${activeId}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId])

  if (diagnostics.length === 0) return <p className="p-4 text-ink-muted">Nenhum diagnóstico.</p>

  return (
    <div ref={listRef} className="space-y-4 p-4">
      {ORDER.map((category) => {
        const items = diagnostics.filter((diagnostic) => diagnostic.category === category)
        if (items.length === 0) return null
        return (
          <section key={category} aria-label={DIAGNOSTIC_LABELS[category]}>
            <h3 className="font-medium text-ink">
              {DIAGNOSTIC_LABELS[category]} ({COUNT.format(items.length)})
            </h3>
            <p className="mb-1 text-xs text-ink-faint">{EXPLANATIONS[category]}</p>
            <ul className="space-y-1">
              {items.map((diagnostic) => (
                <li
                  key={diagnostic.id}
                  data-diagnostic-id={diagnostic.id}
                  aria-current={diagnostic.id === activeId ? 'true' : undefined}
                  className={cn('flex items-start gap-2 rounded text-sm', diagnostic.id === activeId && 'bg-accent/10 outline outline-1 outline-accent/40')}
                >
                  <SeverityIcon severity={diagnostic.severity} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-ink">{diagnostic.message}</p>
                    <p className="flex flex-wrap gap-x-3 text-xs text-ink-faint">
                      {diagnostic.line !== null && <span>linha {COUNT.format(diagnostic.line)}</span>}
                      {diagnostic.elementId !== null ? (
                        <ElementLink diagnostic={diagnostic} element={elementsById.get(diagnostic.elementId) ?? null} onShow={onShow} />
                      ) : (
                        <span>observação geral, sem elemento associado</span>
                      )}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

function ElementLink({
  diagnostic,
  element,
  onShow,
}: {
  diagnostic: LabDiagnostic
  element: LabElement | null
  onShow: (diagnostic: LabDiagnostic) => void
}) {
  // Identidade que não existe no documento não seleciona nada: é dito, não adivinhado.
  if (!element) return <span>elemento associado não encontrado no documento</span>
  return (
    <>
      <span className="text-ink-muted">{elementTitle(element)}</span>
      <button type="button" className="focus-ring rounded text-accent-ink underline" onClick={() => onShow(diagnostic)}>
        Mostrar elemento
      </button>
    </>
  )
}

function SeverityIcon({ severity }: { severity: LabDiagnostic['severity'] }) {
  const common = 'mt-0.5 size-4 shrink-0'
  if (severity === 'error') return <OctagonX aria-label="Erro" className={`${common} text-danger`} />
  if (severity === 'warning') return <AlertTriangle aria-label="Aviso" className={`${common} text-warning`} />
  return <Info aria-label="Informação" className={`${common} text-ink-faint`} />
}
