import { useState } from 'react'
import { Check, Copy, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const STATES = {
  idle: { label: 'Copiar', icon: Copy },
  copied: { label: 'Copiado!', icon: Check },
  failed: { label: 'Não copiado', icon: X },
}

interface CopyButtonProps {
  text: string
  className?: string
}

export function CopyButton({ text, className }: CopyButtonProps) {
  const [state, setState] = useState<keyof typeof STATES>('idle')
  const { label, icon: Icon } = STATES[state]

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      // clipboard unavailable (non-HTTPS, unsupported browser or denied permission)
      setState('failed')
    }
    setTimeout(() => setState('idle'), 2000)
  }

  return (
    <Button
      variant="primary"
      size="sm"
      onClick={handleCopy}
      disabled={!text}
      // Fixed minimum so the label change doesn't shift neighbouring controls.
      className={cn('min-w-28', className)}
    >
      <Icon aria-hidden />
      <span aria-live="polite">{label}</span>
    </Button>
  )
}
