import { HashRouter, Routes, Route } from 'react-router-dom'
import { MainLayout } from '@/components/layout/MainLayout'
import { AVAILABLE_TOOLS } from '@/config/tools'
import HomePage from '@/features/home'
import NotFoundPage from '@/features/not-found'
import { TOOL_PAGES } from './tool-pages'

export function AppRouter() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route index element={<HomePage />} />
          {AVAILABLE_TOOLS.map(({ id, path }) => {
            const Page = TOOL_PAGES[id]
            return <Route key={id} path={path} element={<Page />} />
          })}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
