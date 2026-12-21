import { Check } from 'lucide-react'

interface StatusBarProps {
  input: string
  hasError: boolean
  justConverted: boolean
}

function plural(count: number, singular: string): string {
  return `${count.toLocaleString('pt-BR')} ${singular}${count === 1 ? '' : 's'}`
}

export function StatusBar({ input, hasError, justConverted }: StatusBarProps) {
  const lines = input ? input.split('\n').length : 0

  return (
    <div className="flex h-8 shrink-0 items-center justify-between gap-4 border-t bg-raised px-4 text-xs tabular-nums text-ink-faint md:px-6">
      <span className="whitespace-nowrap">
        {plural(lines, 'linha')} · {plural(input.length, 'caractere')}
      </span>
      <span role="status" className="ml-auto">
        {hasError ? (
          <span className="text-danger">Erro na conversão</span>
        ) : (
          justConverted && (
            <span className="flex items-center gap-1 text-success">
              <Check size={12} aria-hidden />
              <span>Convertido</span>
            </span>
          )
        )}
      </span>
      <span className="hidden sm:inline">Processado neste navegador</span>
    </div>
  )
}
