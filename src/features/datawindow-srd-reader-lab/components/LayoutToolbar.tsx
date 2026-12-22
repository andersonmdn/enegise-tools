import type { LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** Ação da barra. Indisponível: continua focável e, ao ser acionada, explica o motivo. */
export interface ToolbarAction {
  readonly id: string
  readonly label: string
  readonly icon: LucideIcon
  /** `null` = disponível. */
  readonly unavailable: string | null
  /** Só para ferramentas liga/desliga (paleta de criação). */
  readonly pressed?: boolean
  readonly shortcut?: string
  readonly onClick: () => void
}

interface LayoutToolbarProps {
  /** Grupos de ações, separados por divisores, na ordem. */
  groups: readonly (readonly ToolbarAction[])[]
  /** Resumo da seleção à direita: quantidade e referência. */
  summary: string
  onUnavailable: (action: ToolbarAction) => void
}

/**
 * Segunda barra do editor, no espírito da barra de layout do painter do PowerBuilder: paleta de
 * criação, duplicar e excluir, alinhar, distribuir e igualar dimensões. Fica sob a barra de
 * ferramentas do protótipo, sem tela própria para cada recurso.
 */
export function LayoutToolbar({ groups, summary, onUnavailable }: LayoutToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Layout e controles"
      className="flex h-9 shrink-0 items-center gap-0.5 overflow-x-auto overflow-y-hidden border-b bg-raised/40 px-2 [scrollbar-width:none] coarse:h-12"
    >
      {groups.map((group, index) => (
        <div key={group[0]?.id ?? index} className="flex shrink-0 items-center gap-0.5">
          {index > 0 && <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-line" />}
          {group.map((action) => (
            <ActionButton key={action.id} action={action} onUnavailable={onUnavailable} />
          ))}
        </div>
      ))}
      <div className="min-w-2 flex-1" />
      <p data-testid="selection-summary" className="hidden shrink-0 truncate text-[11px] text-ink-faint lg:block">
        {summary}
      </p>
    </div>
  )
}

function ActionButton({ action, onUnavailable }: { action: ToolbarAction; onUnavailable: (action: ToolbarAction) => void }) {
  const { icon: Icon } = action
  const disabled = action.unavailable !== null
  const title = disabled
    ? `${action.label}: indisponível, ${action.unavailable}`
    : action.shortcut
      ? `${action.label} (${action.shortcut})`
      : action.label
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={action.label}
      aria-disabled={disabled || undefined}
      aria-pressed={action.pressed}
      title={title}
      onClick={() => (disabled ? onUnavailable(action) : action.onClick())}
      className={cn('size-7 coarse:size-11', action.pressed && 'bg-line text-ink hover:bg-line', disabled && 'opacity-40 hover:bg-transparent')}
    >
      <Icon aria-hidden />
    </Button>
  )
}
