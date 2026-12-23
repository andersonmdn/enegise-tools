import { lazy } from 'react'
import { HashRouter, Navigate, Routes, Route } from 'react-router-dom'
import { MainLayout } from '@/components/layout/MainLayout'
import { DATAWINDOW_BETA_PATH, DATAWINDOW_EDITOR_PROTOTYPE, SRD_LOCAL_VALIDATOR, SRD_READER_LAB, SRD_VALIDATION_KIT } from '@/config/prototypes'
import { AVAILABLE_TOOLS } from '@/config/tools'
import HomePage from '@/features/home'
import NotFoundPage from '@/features/not-found'
import { TOOL_PAGES } from './tool-pages'

const DataWindowEditorPrototype = lazy(() => import('@/features/datawindow-editor-prototype'))
const SrdLocalValidator = lazy(() => import('@/features/srd-local-validator'))
const SrdValidationKit = lazy(() => import('@/features/srd-validation-kit'))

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
          <Route path={DATAWINDOW_EDITOR_PROTOTYPE.path} element={<DataWindowEditorPrototype />} />
          <Route path={SRD_LOCAL_VALIDATOR.path} element={<SrdLocalValidator />} />
          {/* Endereço antigo do laboratório, mantido por compatibilidade: leva ao Beta. */}
          <Route path={SRD_READER_LAB.path} element={<Navigate to={DATAWINDOW_BETA_PATH} replace />} />
          <Route path={SRD_VALIDATION_KIT.path} element={<SrdValidationKit />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
