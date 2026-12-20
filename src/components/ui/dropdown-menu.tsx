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
