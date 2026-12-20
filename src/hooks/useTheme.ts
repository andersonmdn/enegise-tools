import { useState, useEffect } from 'react'

type Theme = 'light' | 'dark' | 'system'

const CYCLE: Theme[] = ['system', 'light', 'dark']
const VALID_THEMES: Theme[] = ['light', 'dark', 'system']

function applyTheme(theme: Theme) {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark)
  document.documentElement.classList.toggle('dark', isDark)
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => {
    const saved = localStorage.getItem('theme')
    return (saved && VALID_THEMES.includes(saved as Theme)) ? (saved as Theme) : 'system'
  })

  useEffect(() => {
    applyTheme(theme)

    if (theme !== 'system') return

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = () => applyTheme('system')
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [theme])

  function setTheme(next: Theme) {
    try {
      localStorage.setItem('theme', next)
    } catch {
      // localStorage unavailable (private browsing) — proceed with in-memory state
    }
    setThemeState(next)
  }

  function cycleTheme() {
    setTheme(CYCLE[(CYCLE.indexOf(theme) + 1) % CYCLE.length])
  }

  return { theme, setTheme, cycleTheme }
}
