import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PanelHeader } from './PanelHeader'

interface InputPanelProps {
  ref?: React.Ref<HTMLTextAreaElement>
  value: string
  onChange: (value: string) => void
  onClear: () => void
  label: string
  placeholder: string
}

export function InputPanel({ ref, value, onChange, onClear, label, placeholder }: InputPanelProps) {
  return (
    <div className="flex h-full flex-col">
      <PanelHeader label={label}>
        {value && (
          <Button variant="ghost" size="sm" onClick={onClear} aria-label="Limpar entrada" className="-mr-3">
            <X aria-hidden />
            Limpar
          </Button>
        )}
      </PanelHeader>
      <textarea
        ref={ref}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={`Entrada: ${label}`}
        className="code-text focus-line min-h-0 w-full flex-1 resize-none bg-transparent px-4 py-4 text-ink placeholder:text-ink-faint coarse:text-base md:px-6"
        spellCheck={false}
      />
    </div>
  )
}
