import { lazy, type ComponentType } from 'react'

/** Page for each available tool, keyed by tool id. Each one loads on first visit. */
export const TOOL_PAGES: Record<string, ComponentType> = {
  'ado-markdown': lazy(() => import('@/features/ado-markdown')),
  // DataWindow Editor (Beta): a página é a do Laboratório de SRD (ver o plano, seção 8.3, 2026-12-23).
  'datawindow-beta': lazy(() => import('@/features/datawindow-srd-reader-lab')),
}
