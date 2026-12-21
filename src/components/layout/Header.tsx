import { useLocation } from 'react-router-dom'
import { Menu, PanelLeft, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Tooltip } from '@/components/ui/tooltip'
import { DATAWINDOW_EDITOR_PROTOTYPE, SRD_LOCAL_VALIDATOR, SRD_READER_LAB } from '@/config/prototypes'
import { CATEGORY_LABELS, TOOLS } from '@/config/tools'
import { ThemeMenu } from './ThemeMenu'

interface HeaderProps {
  sidebarCollapsed: boolean
  onToggleSidebar: () => void
  onOpenMenu: () => void
  onOpenSearch: () => void
}

function pageName(pathname: string): string {
  if (pathname === '/') return 'Início'
  if (pathname === DATAWINDOW_EDITOR_PROTOTYPE.path) return DATAWINDOW_EDITOR_PROTOTYPE.name
  if (pathname === SRD_LOCAL_VALIDATOR.path) return SRD_LOCAL_VALIDATOR.name
  if (pathname === SRD_READER_LAB.path) return SRD_READER_LAB.name
  return 'Página não encontrada'
}

export function Header({ sidebarCollapsed, onToggleSidebar, onOpenMenu, onOpenSearch }: HeaderProps) {
  const { pathname } = useLocation()
  const tool = TOOLS.find(t => t.path === pathname)
  const toggleLabel = sidebarCollapsed ? 'Expandir barra lateral' : 'Recolher barra lateral'

  return (
    <header className="flex h-12 shrink-0 items-center gap-0.5 bg-frame px-1 md:gap-2 md:pl-1 md:pr-3">
      <Button variant="ghost" size="icon" onClick={onOpenMenu} aria-label="Abrir menu" className="md:hidden">
        <Menu aria-hidden />
      </Button>
      <Tooltip content={<>{toggleLabel}<Kbd>Ctrl B</Kbd></>}>
        <Button
          variant="ghost"
          size="icon"
          onClick={onToggleSidebar}
          aria-label={toggleLabel}
          className="hidden md:inline-flex"
        >
          <PanelLeft aria-hidden />
        </Button>
      </Tooltip>

      <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
        {tool ? (
          <>
            <span className="hidden text-ink-faint sm:inline">{CATEGORY_LABELS[tool.category]}</span>
            <span aria-hidden className="hidden text-ink-faint sm:inline">/</span>
            <span className="text-balance font-medium leading-[18px] text-ink">{tool.name}</span>
          </>
        ) : (
          <span className="font-medium text-ink">{pageName(pathname)}</span>
        )}
      </div>

      <Button
        variant="secondary"
        size="sm"
        onClick={onOpenSearch}
        aria-label="Buscar ferramenta"
        aria-keyshortcuts="Control+K"
        className="hidden w-52 justify-start px-2.5 font-normal text-ink-faint md:inline-flex coarse:h-10"
      >
        <Search aria-hidden />
        Buscar
        <span className="ml-auto"><Kbd>Ctrl K</Kbd></span>
      </Button>
      <Button
        variant="ghost"
        size="icon"
        onClick={onOpenSearch}
        aria-label="Buscar ferramenta"
        className="md:hidden"
      >
        <Search aria-hidden />
      </Button>
      <ThemeMenu />
    </header>
  )
}
