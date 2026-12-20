import { Suspense, useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { ErrorBoundary } from '@/components/shared/ErrorBoundary'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { useSidebar } from '@/hooks/useSidebar'
import { cn } from '@/lib/utils'
import { CommandPalette } from './CommandPalette'
import { Header } from './Header'
import { Sidebar } from './Sidebar'

export function MainLayout() {
  const { pathname } = useLocation()
  const { collapsed, setCollapsed } = useSidebar()
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      const key = event.key.toLowerCase()
      if (key === 'k') {
        event.preventDefault()
        setMenuOpen(false)
        setSearchOpen(open => !open)
      } else if (key === 'b') {
        event.preventDefault()
        setCollapsed(!collapsed)
      }
    }
    window.addEventListener('keydown', handleShortcut)
    return () => window.removeEventListener('keydown', handleShortcut)
  })

  return (
    <div className="flex h-dvh overflow-hidden bg-frame">
      <aside
        className={cn(
          'hidden shrink-0 overflow-hidden transition-[width] md:block',
          collapsed ? 'w-14' : 'w-[272px]',
        )}
      >
        <Sidebar collapsed={collapsed} onExpand={() => setCollapsed(false)} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <Header
          sidebarCollapsed={collapsed}
          onToggleSidebar={() => setCollapsed(!collapsed)}
          onOpenMenu={() => setMenuOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
        />
        <main className="min-h-0 flex-1 overflow-y-auto border-t bg-surface md:rounded-tl-xl md:border-l">
          <ErrorBoundary key={pathname}>
            <Suspense fallback={<p role="status" className="p-6 text-ink-muted">Carregando…</p>}>
              <Outlet />
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent title="Menu" placement="left">
          <Sidebar onNavigate={() => setMenuOpen(false)} />
        </DialogContent>
      </Dialog>
      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
}
