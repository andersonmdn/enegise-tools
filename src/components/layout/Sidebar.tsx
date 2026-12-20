import { NavLink } from 'react-router-dom'
import { Home } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { TOOLS, CATEGORIES, CATEGORY_LABELS, type Tool } from '@/config/tools'

function SidebarToolLink({ tool }: { tool: Tool }) {
  const Icon = tool.icon
  const isAvailable = tool.status === 'available'

  if (!isAvailable) {
    return (
      <div className="flex items-center gap-2 rounded-md px-3 py-1.5 text-sm text-muted-foreground/60 cursor-not-allowed">
        <Icon size={14} className="shrink-0" />
        <span className="truncate">{tool.name}</span>
        <span className="ml-auto shrink-0 text-[10px] bg-muted text-muted-foreground rounded px-1">em breve</span>
      </div>
    )
  }

  return (
    <NavLink
      to={tool.path}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm transition-colors',
          isActive
            ? 'bg-primary/10 text-primary font-medium'
            : 'text-muted-foreground hover:bg-accent hover:text-foreground'
        )
      }
    >
      <Icon size={14} className="shrink-0" />
      <span className="truncate">{tool.name}</span>
    </NavLink>
  )
}

export function Sidebar() {
  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-border bg-card">
      <div className="flex h-14 items-center gap-2 border-b border-border px-4">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground text-xs font-bold">
          ET
        </div>
        <span className="font-semibold text-sm text-foreground">EnergiseTools</span>
      </div>

      <nav className="flex-1 overflow-y-auto py-3 px-2">
        <NavLink
          to="/"
          end
          className={({ isActive }) =>
            cn(
              'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm mb-3 transition-colors',
              isActive
                ? 'bg-primary/10 text-primary font-medium'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'
            )
          }
        >
          <Home size={14} className="shrink-0" />
          <span>Início</span>
        </NavLink>

        {CATEGORIES.map(category => (
          <div key={category} className="mb-4">
            <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              {CATEGORY_LABELS[category]}
            </p>
            <div className="space-y-0.5">
              {TOOLS.filter(t => t.category === category).map(tool => (
                <SidebarToolLink key={tool.id} tool={tool} />
              ))}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  )
}
