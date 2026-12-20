import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface InputPanelProps {
  value: string
  onChange: (value: string) => void
  onClear: () => void
  label: string
  placeholder: string
}

export function InputPanel({ value, onChange, onClear, label, placeholder }: InputPanelProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="mb-1.5 flex h-9 items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        {value && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onClear}
            className="h-6 gap-1 px-2 text-xs text-muted-foreground"
            aria-label="Limpar entrada"
          >
            <X size={12} />
            Limpar
          </Button>
        )}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={`Entrada: ${label}`}
        className="min-h-0 flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 font-mono text-sm focus:outline-none focus:ring-1 focus:ring-ring"
        spellCheck={false}
      />
    </div>
  )
}
