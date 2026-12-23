import { useEffect, useId, useRef } from 'react'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { ChevronRight, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Item do menu contextual: só dados. Ao escolher, o menu devolve o `id` a quem o abriu
 * (`onAction`), que executa o comando que já existe (o mesmo da barra ou do painel). O menu não
 * conhece documento nem estado da ferramenta.
 */
export interface ContextAction {
  readonly kind: 'action'
  readonly id: string
  readonly label: string
  readonly icon?: LucideIcon
  readonly shortcut?: string
  /** Motivo de estar indisponível; `null` = disponível. Item indisponível aparece desabilitado, com o motivo. */
  readonly unavailable?: string | null
  /** Ação que remove algo do documento: destacada. */
  readonly destructive?: boolean
}

export interface ContextSubmenu {
  readonly kind: 'submenu'
  readonly id: string
  readonly label: string
  readonly icon?: LucideIcon
  readonly unavailable?: string | null
  readonly items: readonly ContextAction[]
}

export type ContextEntry = ContextAction | ContextSubmenu | { readonly kind: 'separator'; readonly id: string }

export interface ContextMenuState {
  /** Ponto da tela (pixels CSS da janela) onde o menu abre. */
  readonly x: number
  readonly y: number
  /** Título curto do menu: o elemento, a seleção ou a banda. */
  readonly title: string
  readonly entries: readonly ContextEntry[]
}

interface ContextMenuProps {
  /** Monta o menu aberto (a cada render, com o estado atual de quem o usa); `null` = fechado. */
  build: (() => ContextMenuState | null) | null
  /** Item escolhido (o menu fecha em seguida). */
  onAction: (id: string) => void
  onClose: () => void
  /** Chamado depois de fechar, para devolver o foco a quem abriu o menu (ou ao painel escolhido). */
  onClosed: () => void
}

const ITEM =
  'flex min-h-8 cursor-pointer select-none items-center gap-2 rounded px-2 py-1 text-sm text-ink outline-none data-[highlighted]:bg-line coarse:min-h-11'

/**
 * Menu contextual controlado: abre num ponto da janela (o do ponteiro ou o de um elemento, pelo
 * teclado) e não sai dela. Teclado e foco seguem o padrão de menus do Radix (setas, Enter, Esc,
 * letra inicial). O menu nativo do navegador continua valendo em todo lugar onde quem usa este
 * componente não o abre.
 */
export function ContextMenu({ build, onAction, onClose, onClosed }: ContextMenuProps) {
  const menu = build ? build() : null
  const contentRef = useRef<HTMLDivElement>(null)
  const labelId = useId()
  // Uma abertura nova (outro ponto ou outro alvo), não um novo render com o menu já aberto.
  const opening = menu ? `${menu.x}:${menu.y}:${menu.title}` : null
  useEffect(() => {
    if (!opening) return
    // Intencional: o Radix foca o contêiner; aqui o foco vai ao primeiro item disponível, para Enter
    // executar logo e as setas percorrerem a partir dele (também quando aberto pelo teclado).
    contentRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus({ preventScroll: true })
  }, [opening])
  return (
    <Menu.Root open={menu !== null} onOpenChange={(open) => !open && onClose()} modal={false}>
      <Menu.Trigger asChild>
        {/* Âncora invisível no ponto do clique: o Radix posiciona o menu a partir dela. */}
        <span
          aria-hidden
          tabIndex={-1}
          data-testid="context-menu-anchor"
          style={{ position: 'fixed', left: menu?.x ?? 0, top: menu?.y ?? 0, width: 0, height: 0, pointerEvents: 'none' }}
        />
      </Menu.Trigger>
      {menu && (
        <Menu.Portal>
          <Menu.Content
            ref={contentRef}
            data-context-menu=""
            // O nome do menu é o título visível (o Radix apontaria para a âncora invisível).
            aria-labelledby={labelId}
            side="bottom"
            align="start"
            sideOffset={2}
            collisionPadding={8}
            loop
            onCloseAutoFocus={(event) => {
              event.preventDefault()
              onClosed()
            }}
            className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-52 max-w-80 overflow-y-auto rounded-lg border border-line bg-raised p-1 shadow-overlay"
          >
            <Menu.Label id={labelId} className="truncate px-2 pb-1 pt-0.5 text-xs font-medium text-ink-faint">{menu.title}</Menu.Label>
            {menu.entries.map((entry) => (
              <Entry key={entry.id} entry={entry} onAction={onAction} />
            ))}
          </Menu.Content>
        </Menu.Portal>
      )}
    </Menu.Root>
  )
}

function Entry({ entry, onAction }: { entry: ContextEntry; onAction: (id: string) => void }) {
  if (entry.kind === 'separator') return <Menu.Separator className="-mx-1 my-1 h-px bg-line" />
  if (entry.kind === 'action') return <ActionItem action={entry} onAction={onAction} />
  const disabled = !!entry.unavailable || entry.items.length === 0
  // Submenu indisponível: um item comum, focável e lido com o motivo, que não abre nada.
  if (disabled) return <ActionItem action={{ kind: 'action', id: entry.id, label: entry.label, icon: entry.icon, unavailable: entry.unavailable ?? 'nada a escolher' }} onAction={onAction} />
  const Icon = entry.icon
  return (
    <Menu.Sub>
      <Menu.SubTrigger className={ITEM}>
        {Icon ? <Icon size={16} aria-hidden className="shrink-0" /> : <span className="w-4 shrink-0" />}
        <ItemText label={entry.label} reason={entry.unavailable ?? null} />
        <ChevronRight size={14} aria-hidden className="ml-auto shrink-0 text-ink-faint" />
      </Menu.SubTrigger>
      <Menu.Portal>
        <Menu.SubContent
          sideOffset={4}
          collisionPadding={8}
          loop
          className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] min-w-48 max-w-80 overflow-y-auto rounded-lg border border-line bg-raised p-1 shadow-overlay"
        >
          {entry.items.map((item) => (
            <ActionItem key={item.id} action={item} onAction={onAction} />
          ))}
        </Menu.SubContent>
      </Menu.Portal>
    </Menu.Sub>
  )
}

function ActionItem({ action, onAction }: { action: ContextAction; onAction: (id: string) => void }) {
  const disabled = !!action.unavailable
  const Icon = action.icon
  return (
    <Menu.Item
      // Indisponível continua focável pelas setas (o motivo é lido), mas não executa nem fecha o menu.
      aria-disabled={disabled || undefined}
      onSelect={(event) => {
        if (disabled) event.preventDefault()
        else onAction(action.id)
      }}
      className={cn(ITEM, disabled && 'cursor-default text-ink-faint', !disabled && action.destructive && 'text-danger data-[highlighted]:bg-danger/10')}
    >
      {Icon ? <Icon size={16} aria-hidden className="shrink-0" /> : <span className="w-4 shrink-0" />}
      <ItemText label={action.label} reason={action.unavailable ?? null} />
      {action.shortcut && <kbd className="ml-auto shrink-0 pl-3 font-sans text-xs text-ink-faint">{action.shortcut}</kbd>}
    </Menu.Item>
  )
}

/** Rótulo e, quando indisponível, o motivo logo abaixo (também lido pelo leitor de tela). */
function ItemText({ label, reason }: { label: string; reason: string | null }) {
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate">{label}</span>
      {reason && <span className="whitespace-normal text-xs text-ink-faint">Indisponível: {reason}</span>}
    </span>
  )
}
