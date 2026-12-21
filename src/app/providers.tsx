import { TooltipProvider } from '@/components/ui/tooltip'
import { useTheme } from '@/hooks/useTheme'

interface ProvidersProps {
  children: React.ReactNode
}

export function Providers({ children }: ProvidersProps) {
  useTheme()
  return <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
}
