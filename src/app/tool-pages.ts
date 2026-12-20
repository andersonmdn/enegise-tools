import { lazy, type ComponentType } from 'react'

/** Page for each available tool, keyed by tool id. Each one loads on first visit. */
export const TOOL_PAGES: Record<string, ComponentType> = {
  'ado-markdown': lazy(() => import('@/features/ado-markdown')),
}
