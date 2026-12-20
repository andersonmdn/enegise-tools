import { Link } from 'react-router-dom'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils/cn'
import type { Tool } from '@/config/tools'

interface ToolCardProps {
  tool: Tool
  className?: string
}

export function ToolCard({ tool, className }: ToolCardProps) {
  const Icon = tool.icon
  const isAvailable = tool.status === 'available'

  const inner = (
    <div
      className={cn(
        'flex items-start gap-3 rounded-lg border border-border bg-card p-4 shadow-sm transition-colors',
        isAvailable && 'hover:bg-accent hover:border-primary/30',
        !isAvailable && 'opacity-60 cursor-not-allowed',
        className
      )}
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
        <Icon size={18} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-foreground leading-tight">{tool.name}</span>
          {!isAvailable && (
            <Badge variant="secondary" className="text-xs shrink-0">Em breve</Badge>
          )}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground leading-snug line-clamp-2">
          {tool.description}
        </p>
      </div>
    </div>
  )

  if (!isAvailable) return inner

  return (
    <Link to={tool.path} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg">
      {inner}
    </Link>
  )
}
