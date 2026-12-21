import { useState } from 'react'
import { ChevronDown, Layers, LayoutTemplate, Lock, Table2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { cn } from '@/lib/utils'
import type { DemoDocument, PresentationStyle } from '../model'

export type ViewMode = 'layout' | 'preview'

const MODES: { value: ViewMode; label: string }[] = [
  { value: 'layout', label: 'Layout' },
  { value: 'preview', label: 'Visualizar' },
]

const STYLE_ICONS: Record<PresentationStyle, typeof Table2> = { Tabular: Table2, Freeform: LayoutTemplate, Group: Layers }

interface DocumentHeaderProps {
  doc: DemoDocument
  documents: readonly DemoDocument[]
  mode: ViewMode
  onDocumentChange: (name: string) => void
  onModeChange: (mode: ViewMode) => void
}

export function DocumentHeader({ doc, documents, mode, onDocumentChange, onModeChange }: DocumentHeaderProps) {
  const [catalogOpen, setCatalogOpen] = useState(false)
  const Icon = STYLE_ICONS[doc.style]

  return (
    <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b py-1.5 pl-2 pr-4">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5">
        <h1 className="sr-only">{doc.name}</h1>
        <Button
          variant="ghost"
          size="sm"
          aria-label={`Exemplo aberto: ${doc.name}. Trocar`}
          aria-haspopup="dialog"
          onClick={() => setCatalogOpen(true)}
          className="gap-1.5 px-2 font-mono font-semibold text-ink"
        >
          <Icon aria-hidden className="text-ink-faint" />
          {doc.name}
          <ChevronDown aria-hidden className="text-ink-faint" />
        </Button>
        <span className="hidden text-xs text-ink-muted sm:inline">
          {doc.title} · {doc.style}
        </span>
        <span className="hidden items-center gap-1 whitespace-nowrap text-xs text-ink-faint sm:flex">
          <Lock size={12} aria-hidden />
          Somente leitura
        </span>
      </div>
      <p className="order-last w-full pl-2 text-[11px] font-medium leading-4 text-warning xl:order-none xl:ml-auto xl:w-auto xl:pl-0">
        PROTÓTIPO VISUAL — DADOS FICTÍCIOS — SEM VALIDAÇÃO POWERBUILDER
      </p>
      <SegmentedControl
        label="Modo de apresentação"
        value={mode}
        options={MODES}
        onChange={onModeChange}
        className="ml-auto xl:ml-0"
      />

      <Dialog open={catalogOpen} onOpenChange={setCatalogOpen}>
        <DialogContent title="Cenários demonstrativos" className="max-h-[calc(100dvh-2rem)] sm:max-w-3xl">
          <ScenarioCatalog
            documents={documents}
            current={doc.name}
            onChoose={name => {
              setCatalogOpen(false)
              onDocumentChange(name)
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  )
}

interface ScenarioCatalogProps {
  documents: readonly DemoDocument[]
  current: string
  onChoose: (name: string) => void
}

function ScenarioCatalog({ documents, current, onChoose }: ScenarioCatalogProps) {
  return (
    <>
      <div className="shrink-0 border-b px-4 py-3">
        <h2 className="text-sm font-medium text-ink">Cenários demonstrativos</h2>
        <p className="mt-0.5 text-xs text-ink-muted">
          Modelos inteiramente fictícios, escritos à mão para avaliar a interface. Nenhum veio de um arquivo SRD.
        </p>
      </div>
      <div
        role="radiogroup"
        aria-label="Cenários demonstrativos"
        // Arrows move the focus between the cards; Enter or Space opens the focused one.
        onKeyDown={event => {
          const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[event.key]
          if (!step) return
          event.preventDefault()
          const cards = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')]
          const index = cards.indexOf(document.activeElement as HTMLElement)
          cards[(index + step + cards.length) % cards.length]?.focus()
        }}
        className="grid min-h-0 gap-2 overflow-y-auto p-3 sm:grid-cols-2"
      >
        {documents.map(doc => {
          const Icon = STYLE_ICONS[doc.style]
          const checked = doc.name === current
          return (
            <button
              key={doc.name}
              type="button"
              role="radio"
              aria-checked={checked}
              tabIndex={checked ? 0 : -1}
              // Radix focuses the first tabbable element when the dialog opens: the current scenario.
              aria-label={`${doc.name}, ${doc.title}, ${doc.style}, ${doc.objects.length} objetos`}
              aria-description={doc.features.join('; ')}
              onClick={() => onChoose(doc.name)}
              className={cn(
                'focus-ring flex flex-col gap-1.5 rounded-lg border p-3 text-left transition-colors',
                checked ? 'border-accent bg-accent/10' : 'border-line hover:border-line-strong hover:bg-raised',
              )}
            >
              <span className="flex w-full items-center gap-2">
                <Icon size={16} aria-hidden className="shrink-0 text-ink-faint" />
                <span className="truncate text-sm font-medium text-ink">{doc.title}</span>
                <span className="ml-auto shrink-0 text-xs text-ink-faint">{doc.style}</span>
              </span>
              <span className="font-mono text-xs text-ink-muted">{doc.name}</span>
              <span className="text-xs tabular-nums text-ink-muted">
                {doc.objects.length} objetos · {doc.bands.length} bandas
                {doc.groups ? ` · ${doc.groups.length} grupos` : ''}
              </span>
              <span className="flex flex-wrap gap-1">
                {doc.features.map(feature => (
                  <span key={feature} className="rounded bg-line px-1.5 py-0.5 text-[11px] text-ink-muted">
                    {feature}
                  </span>
                ))}
              </span>
            </button>
          )
        })}
      </div>
    </>
  )
}
