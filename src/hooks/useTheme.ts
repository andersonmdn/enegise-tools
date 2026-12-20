import { useCallback, useEffect, useSyncExternalStore } from 'react'

export type Theme = 'light' | 'dark' | 'system'

const STORAGE_KEY = 'theme'
const DEFAULT_THEME: Theme = 'dark'
const VALID_THEMES: Theme[] = ['light', 'dark', 'system']
const DARK_QUERY = '(prefers-color-scheme: dark)'

// Every component reads the same source, so a choice made in one place can't
// be overridden by stale state held in another.
const subscribers = new Set<() => void>()
// Only set when localStorage refuses the write (e.g. private browsing).
let unsavedTheme: Theme | null = null

function readTheme(): Theme {
  if (unsavedTheme) return unsavedTheme
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as Theme
    return VALID_THEMES.includes(saved) ? saved : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}

function writeTheme(next: Theme) {
  try {
    localStorage.setItem(STORAGE_KEY, next)
    unsavedTheme = null
  } catch {
    unsavedTheme = next
  }
  subscribers.forEach(notify => notify())
}

function subscribe(notify: () => void) {
  subscribers.add(notify)
  window.addEventListener('storage', notify)
  return () => {
    subscribers.delete(notify)
    window.removeEventListener('storage', notify)
  }
}

function applyTheme(theme: Theme) {
  const isDark = theme === 'dark' || (theme === 'system' && window.matchMedia(DARK_QUERY).matches)
  document.documentElement.classList.toggle('dark', isDark)
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readTheme)

  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system') return

    const media = window.matchMedia(DARK_QUERY)
    const listener = () => applyTheme('system')
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [theme])

  const setTheme = useCallback((next: Theme) => writeTheme(next), [])

  return { theme, setTheme }
}
