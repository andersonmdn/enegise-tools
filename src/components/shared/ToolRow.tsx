import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Tool } from '@/config/tools'

const ROW_CLASS = 'flex items-center gap-4 px-4 py-3'

export function ToolRow({ tool }: { tool: Tool }) {
  const Icon = tool.icon
  const isAvailable = tool.status === 'available'

  const content = (
    <>
      <Icon size={20} aria-hidden className={cn('shrink-0', isAvailable ? 'text-accent-ink' : 'text-ink-faint')} />
      <div className="min-w-0 flex-1">
        <p className={cn('font-medium', isAvailable ? 'text-ink' : 'text-ink-muted')}>{tool.name}</p>
        <p className={isAvailable ? 'text-ink-muted' : 'text-ink-faint'}>{tool.description}</p>
      </div>
    </>
  )

  if (!isAvailable) {
    return (
      <div className={ROW_CLASS}>
        {content}
        <span className="shrink-0 text-xs font-medium text-ink-faint">Em breve</span>
      </div>
    )
  }

  return (
    <Link to={tool.path} className={cn(ROW_CLASS, 'focus-ring-inset group rounded-lg transition-colors hover:bg-raised')}>
      {content}
      <ArrowRight
        size={16}
        aria-hidden
        className="shrink-0 text-ink-faint transition group-hover:translate-x-0.5 group-hover:text-ink"
      />
    </Link>
  )
}
