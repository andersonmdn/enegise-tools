import { ChevronDown, LayoutTemplate, Lock, Table2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SegmentedControl } from '@/components/ui/segmented-control'
import type { DemoDocument } from '../model'

export type ViewMode = 'layout' | 'preview'

const MODES: { value: ViewMode; label: string }[] = [
  { value: 'layout', label: 'Layout' },
  { value: 'preview', label: 'Visualizar' },
]

const STYLE_ICONS = { Tabular: Table2, Freeform: LayoutTemplate }

interface DocumentHeaderProps {
  doc: DemoDocument
  documents: readonly DemoDocument[]
  mode: ViewMode
  onDocumentChange: (name: string) => void
  onModeChange: (mode: ViewMode) => void
}

export function DocumentHeader({ doc, documents, mode, onDocumentChange, onModeChange }: DocumentHeaderProps) {
  return (
    <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b py-1.5 pl-2 pr-4">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5">
        <h1 className="sr-only">{doc.name}</h1>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Exemplo aberto: ${doc.name}. Trocar`}
              className="gap-1.5 px-2 font-mono font-semibold text-ink"
            >
              {doc.name}
              <ChevronDown aria-hidden className="text-ink-faint" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuRadioGroup value={doc.name} onValueChange={onDocumentChange}>
              {documents.map(({ name, style }) => (
                <DropdownMenuRadioItem key={name} value={name} icon={STYLE_ICONS[style]}>
                  <span className="font-mono text-[13px]">{name}</span>
                  <span className="text-xs text-ink-faint">{style}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <span className="hidden text-xs text-ink-muted sm:inline">{doc.style}</span>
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
    </div>
  )
}
