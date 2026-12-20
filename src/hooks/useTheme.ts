import { useState, useEffect } from 'react'

type Theme = 'light' | 'dark' | 'system'

const CYCLE: Theme[] = ['system', 'light', 'dark']

function applyTheme(theme: Theme) {
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const isDark = theme === 'dark' || (theme === 'system' && prefersDark)
  document.documentElement.classList.toggle('dark', isDark)
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => {
    const saved = localStorage.getItem('theme') as Theme | null
    return saved ?? 'system'
  })

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  function setTheme(next: Theme) {
    localStorage.setItem('theme', next)
    setThemeState(next)
  }

  function cycleTheme() {
    setTheme(CYCLE[(CYCLE.indexOf(theme) + 1) % CYCLE.length])
  }

  return { theme, setTheme, cycleTheme }
}
