import { cn } from '@/lib/utils'

/** Nível de detalhe: Simples (PO) ou Avançado (técnico). Só muda a apresentação. */
export type DetailLevel = 'simple' | 'advanced'

const OPTIONS = [
  { id: 'simple', label: 'Simples', title: 'Informações principais, com nomes em linguagem comum' },
  { id: 'advanced', label: 'Avançado', title: 'Tudo, com nomes técnicos, origem no SRD, diagnósticos e limitações' },
] as const

/**
 * Alternância Simples/Avançado, a mesma na lateral de detalhes e na janela de Padrões: os dois
 * lugares mudam o mesmo estado.
 */
export function DetailToggle({ value, onChange, label, className }: { value: DetailLevel; onChange: (next: DetailLevel) => void; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cn('flex shrink-0 rounded-md border border-line p-0.5', className)}>
      {OPTIONS.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={value === item.id}
          title={item.title}
          onClick={() => onChange(item.id)}
          className={cn(
            'focus-ring rounded px-2 py-0.5 text-xs font-medium transition-colors coarse:py-2',
            value === item.id ? 'bg-accent/15 text-ink' : 'text-ink-muted hover:bg-raised hover:text-ink',
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
