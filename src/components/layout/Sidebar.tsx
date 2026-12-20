import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ChevronRight, Home, Map, type LucideIcon } from 'lucide-react'
import { Logo } from '@/components/shared/Logo'
import { Tooltip } from '@/components/ui/tooltip'
import { AVAILABLE_TOOLS, CATEGORY_LABELS, PLANNED_TOOLS, groupByCategory } from '@/config/tools'
import { cn } from '@/lib/utils'

const ITEM_CLASS =
  'focus-ring-inset relative flex min-h-8 items-center gap-3 rounded-md px-3 py-1.5 text-sm text-ink-muted transition-colors hover:bg-raised hover:text-ink coarse:min-h-11'

interface SidebarLinkProps {
  to: string
  icon: LucideIcon
  label: string
  collapsed: boolean
  onNavigate?: () => void
}

function SidebarLink({ to, icon: Icon, label, collapsed, onNavigate }: SidebarLinkProps) {
  const link = (
    <NavLink
      to={to}
      end
      onClick={onNavigate}
      aria-label={collapsed ? label : undefined}
      className={cn(
        ITEM_CLASS,
        'group aria-[current=page]:bg-surface dark:aria-[current=page]:bg-raised aria-[current=page]:font-medium aria-[current=page]:text-ink',
        collapsed && 'justify-center px-0',
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-1.5 left-0 hidden w-[3px] rounded-full bg-accent-ink group-aria-[current=page]:block"
      />
      <Icon size={16} aria-hidden className="shrink-0 group-aria-[current=page]:text-accent-ink" />
      {!collapsed && label}
    </NavLink>
  )

  return collapsed ? <Tooltip content={label} side="right">{link}</Tooltip> : link
}

interface SidebarProps {
  collapsed?: boolean
  onExpand?: () => void
  onNavigate?: () => void
}

export function Sidebar({ collapsed = false, onExpand, onNavigate }: SidebarProps) {
  const [plannedOpen, setPlannedOpen] = useState(false)

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-frame">
      <Link
        to="/"
        onClick={onNavigate}
        aria-label="EnergiseTools, ir para o início"
        className={cn(
          'focus-ring-inset flex h-12 shrink-0 items-center gap-2.5 text-sm font-semibold text-ink',
          collapsed ? 'justify-center' : 'px-4',
        )}
      >
        <Logo />
        {!collapsed && 'EnergiseTools'}
      </Link>

      <nav aria-label="Ferramentas" className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-2 pb-4 pt-2">
        <SidebarLink to="/" icon={Home} label="Início" collapsed={collapsed} onNavigate={onNavigate} />

        {groupByCategory(AVAILABLE_TOOLS).map(({ category, tools }) => (
          <div key={category} role="group" aria-label={CATEGORY_LABELS[category]} className="mt-4">
            {collapsed ? (
              <div aria-hidden className="mx-3 mb-2 border-t" />
            ) : (
              <p className="mb-1 px-3 text-xs font-medium text-ink-faint">{CATEGORY_LABELS[category]}</p>
            )}
            {tools.map(tool => (
              <SidebarLink
                key={tool.id}
                to={tool.path}
                icon={tool.icon}
                label={tool.name}
                collapsed={collapsed}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        ))}

        <div className="mt-4">
          {collapsed ? (
            <>
              <div aria-hidden className="mx-3 mb-2 border-t" />
              <Tooltip content={`Planejadas (${PLANNED_TOOLS.length})`} side="right">
                <button
                  type="button"
                  aria-label="Mostrar ferramentas planejadas"
                  onClick={() => {
                    setPlannedOpen(true)
                    onExpand?.()
                  }}
                  className={cn(ITEM_CLASS, 'w-full justify-center px-0')}
                >
                  <Map size={16} aria-hidden />
                </button>
              </Tooltip>
            </>
          ) : (
            <>
              <button
                type="button"
                aria-expanded={plannedOpen}
                onClick={() => setPlannedOpen(open => !open)}
                className={cn(ITEM_CLASS, 'w-full')}
              >
                <ChevronRight
                  size={16}
                  aria-hidden
                  className={cn('shrink-0 transition-transform', plannedOpen && 'rotate-90')}
                />
                Planejadas
                <span className="ml-auto text-xs tabular-nums text-ink-faint">{PLANNED_TOOLS.length}</span>
              </button>
              {plannedOpen &&
                groupByCategory(PLANNED_TOOLS).map(({ category, tools }) => (
                  <div key={category} className="mt-3">
                    <p className="mb-1 px-3 text-xs font-medium text-ink-faint">{CATEGORY_LABELS[category]}</p>
                    <ul>
                      {tools.map(({ id, name, icon: Icon }) => (
                        <li key={id} className="flex min-h-7 items-center gap-3 px-3 py-1 text-sm text-ink-faint">
                          <Icon size={16} aria-hidden className="shrink-0" />
                          {name}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
            </>
          )}
        </div>
      </nav>
    </div>
  )
}
