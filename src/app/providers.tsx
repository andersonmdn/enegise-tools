import { useEffect } from 'react'
import { useTheme } from '@/hooks/useTheme'

function ThemeInitialiser() {
  const { theme } = useTheme()
  useEffect(() => {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    const isDark = theme === 'dark' || (theme === 'system' && prefersDark)
    document.documentElement.classList.toggle('dark', isDark)
  }, [theme])
  return null
}

interface ProvidersProps {
  children: React.ReactNode
}

export function Providers({ children }: ProvidersProps) {
  return (
    <>
      <ThemeInitialiser />
      {children}
    </>
  )
}
