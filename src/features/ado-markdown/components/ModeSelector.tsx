import { SegmentedControl } from '@/components/ui/segmented-control'
import type { ConversionDirection, ConversionMode, ConversionType } from '../types'

interface ModeSelectorProps {
  mode: ConversionMode
  onChange: (mode: ConversionMode) => void
}

const DIRECTIONS: { value: ConversionDirection; label: string }[] = [
  { value: 'md-to-ado', label: 'Markdown → ADO' },
  { value: 'ado-to-md', label: 'ADO → Markdown' },
]

const TYPES: { value: ConversionType; label: string }[] = [
  { value: 'work-item', label: 'Work Item' },
  { value: 'wiki', label: 'Wiki' },
]

export function ModeSelector({ mode, onChange }: ModeSelectorProps) {
  return (
    <div className="flex flex-wrap gap-2">
      <SegmentedControl
        label="Direção da conversão"
        value={mode.direction}
        options={DIRECTIONS}
        // Changing direction resets the ADO type to Work Item.
        onChange={direction => onChange({ direction, type: 'work-item' })}
      />
      <SegmentedControl
        label="Tipo ADO"
        value={mode.type}
        options={TYPES}
        onChange={type => onChange({ ...mode, type })}
      />
    </div>
  )
}
