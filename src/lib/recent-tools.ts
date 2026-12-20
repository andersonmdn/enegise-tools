import { AVAILABLE_TOOLS, type Tool } from '@/config/tools'

const RECENTS_KEY = 'recentTools'
const MAX_RECENTS = 5

export function recordToolVisit(toolId: string) {
  try {
    const raw = localStorage.getItem(RECENTS_KEY)
    const existing: string[] = raw ? JSON.parse(raw) : []
    const updated = [toolId, ...existing.filter(id => id !== toolId)].slice(0, MAX_RECENTS)
    localStorage.setItem(RECENTS_KEY, JSON.stringify(updated))
  } catch {
    // localStorage unavailable or corrupted — proceed silently
  }
}

export function getRecentTools(): Tool[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY)
    if (!raw) return []
    const ids: string[] = JSON.parse(raw)
    return ids.flatMap(id => AVAILABLE_TOOLS.filter(t => t.id === id))
  } catch {
    return []
  }
}
