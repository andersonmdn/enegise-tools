import { HashRouter, Routes, Route } from 'react-router-dom'
import { MainLayout } from '@/components/layout/MainLayout'
import HomePage from '@/features/home/index'
import AdoMarkdownPage from '@/features/ado-markdown/index'

function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <p className="text-6xl font-bold text-muted-foreground/30">404</p>
      <p className="mt-4 text-lg font-medium text-foreground">Página não encontrada</p>
      <p className="mt-1 text-sm text-muted-foreground">
        A ferramenta que você buscou não existe ainda.
      </p>
    </div>
  )
}

export function AppRouter() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route index element={<HomePage />} />
          <Route path="tools/ado-markdown" element={<AdoMarkdownPage />} />
          {/* Feature routes will be added here by each feature plan */}
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
