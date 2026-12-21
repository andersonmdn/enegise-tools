import { useState } from 'react'
import { useMediaQuery } from './useMediaQuery'

const STORAGE_KEY = 'sidebarCollapsed'

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

/**
 * Wide screens remember the user's choice. Tablets always start collapsed,
 * because there the expanded sidebar takes a third of the work area.
 */
export function useSidebar() {
  const isWide = useMediaQuery('(min-width: 1024px)')
  const [wideCollapsed, setWideCollapsed] = useState(readCollapsed)
  const [tabletCollapsed, setTabletCollapsed] = useState(true)
  const collapsed = isWide ? wideCollapsed : tabletCollapsed

  function setCollapsed(next: boolean) {
    if (!isWide) {
      setTabletCollapsed(next)
      return
    }
    setWideCollapsed(next)
    try {
      localStorage.setItem(STORAGE_KEY, String(next))
    } catch {
      // localStorage unavailable — the choice lasts for this session only
    }
  }

  return { collapsed, setCollapsed }
}
