import { useLocation } from 'react-router-dom'
import { Sun, Moon, Monitor } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/hooks/useTheme'
import { TOOLS } from '@/config/tools'

function ThemeIcon({ theme }: { theme: 'light' | 'dark' | 'system' }) {
  if (theme === 'light') return <Sun size={15} />
  if (theme === 'dark') return <Moon size={15} />
  return <Monitor size={15} />
}

export function Header() {
  const { theme, cycleTheme } = useTheme()
  const location = useLocation()

  const currentTool = TOOLS.find(t => t.path === location.pathname)
  const breadcrumb = currentTool ? currentTool.name : 'Início'

  return (
    <header className="flex h-14 items-center justify-between border-b border-border bg-card px-4">
      <span className="text-sm text-muted-foreground">
        EnergiseTools
        {currentTool && (
          <>
            <span className="mx-1.5 text-muted-foreground/40">/</span>
            <span className="text-foreground">{breadcrumb}</span>
          </>
        )}
      </span>
      <Button
        variant="ghost"
        size="icon"
        onClick={cycleTheme}
        aria-label="Alternar tema"
        className="h-8 w-8"
      >
        <ThemeIcon theme={theme} />
      </Button>
    </header>
  )
}
