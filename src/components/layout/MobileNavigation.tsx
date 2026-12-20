import { NavLink } from 'react-router-dom'
import { Home } from 'lucide-react'
import { cn } from '@/lib/utils/cn'
import { TOOLS } from '@/config/tools'

const MOBILE_TOOLS = TOOLS.filter(t => t.status === 'available').slice(0, 4)

export function MobileNavigation() {
  return (
    <nav className="flex h-16 items-center justify-around border-t border-border bg-card px-2">
      <NavLink
        to="/"
        end
        className={({ isActive }) =>
          cn(
            'flex flex-col items-center gap-0.5 rounded-md px-3 py-1 text-xs',
            isActive ? 'text-primary' : 'text-muted-foreground'
          )
        }
      >
        <Home size={18} />
        <span>Início</span>
      </NavLink>

      {MOBILE_TOOLS.map(tool => {
        const Icon = tool.icon
        return (
          <NavLink
            key={tool.id}
            to={tool.path}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-0.5 rounded-md px-3 py-1 text-xs',
                isActive ? 'text-primary' : 'text-muted-foreground'
              )
            }
          >
            <Icon size={18} />
            <span className="max-w-[60px] truncate">{tool.name.split(' ')[0]}</span>
          </NavLink>
        )
      })}
    </nav>
  )
}
