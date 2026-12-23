import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, type LucideIcon } from 'lucide-react'

export const DropdownMenu = Menu.Root
export const DropdownMenuTrigger = Menu.Trigger
export const DropdownMenuRadioGroup = Menu.RadioGroup

export function DropdownMenuContent({ children }: { children: React.ReactNode }) {
  return (
    <Menu.Portal>
      <Menu.Content
        align="end"
        sideOffset={6}
        collisionPadding={8}
        className="z-50 min-w-40 animate-fade-in rounded-lg border border-line bg-raised p-1 shadow-overlay"
      >
        {children}
      </Menu.Content>
    </Menu.Portal>
  )
}

const ITEM =
  'flex h-8 cursor-pointer select-none items-center gap-2 rounded px-2 text-sm text-ink-muted outline-none data-[disabled]:cursor-default data-[disabled]:opacity-50 data-[highlighted]:bg-line data-[highlighted]:text-ink coarse:h-11'

interface DropdownMenuItemProps {
  icon?: LucideIcon
  onSelect: () => void
  disabled?: boolean
  /** Texto à direita (contador, atalho). */
  trailing?: React.ReactNode
  children: React.ReactNode
}

export function DropdownMenuItem({ icon: Icon, onSelect, disabled, trailing, children }: DropdownMenuItemProps) {
  return (
    <Menu.Item onSelect={onSelect} disabled={disabled} className={ITEM}>
      {Icon && <Icon size={16} aria-hidden />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {trailing !== undefined && <span className="ml-4 text-xs tabular-nums text-ink-faint">{trailing}</span>}
    </Menu.Item>
  )
}

export function DropdownMenuSeparator() {
  return <Menu.Separator className="my-1 h-px bg-line" />
}

/** Texto explicativo dentro do menu, fora da navegação por teclado. */
export function DropdownMenuNote({ children }: { children: React.ReactNode }) {
  return <div className="max-w-72 px-2 py-1.5 text-xs text-ink-faint">{children}</div>
}

interface DropdownMenuRadioItemProps {
  value: string
  icon: LucideIcon
  children: React.ReactNode
}

export function DropdownMenuRadioItem({ value, icon: Icon, children }: DropdownMenuRadioItemProps) {
  return (
    <Menu.RadioItem
      value={value}
      className="flex h-8 cursor-pointer select-none items-center gap-2 rounded px-2 text-sm text-ink-muted outline-none data-[highlighted]:bg-line data-[highlighted]:text-ink data-[state=checked]:text-ink coarse:h-11"
    >
      <Icon size={16} aria-hidden />
      {children}
      <Menu.ItemIndicator className="ml-auto pl-4">
        <Check size={14} aria-hidden className="text-accent-ink" />
      </Menu.ItemIndicator>
    </Menu.RadioItem>
  )
}
