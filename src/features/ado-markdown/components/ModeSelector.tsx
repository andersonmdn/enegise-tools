import type { ConversionDirection, ConversionMode, ConversionType } from '../types'

interface ModeSelectorProps {
  mode: ConversionMode
  onChange: (mode: ConversionMode) => void
}

const DIRECTION_LABELS: Record<ConversionDirection, string> = {
  'md-to-ado': 'Markdown → ADO',
  'ado-to-md': 'ADO → Markdown',
}

const TYPE_LABELS: Record<ConversionType, string> = {
  'work-item': 'Work Item',
  wiki: 'Wiki',
}

const SELECT_CLASS =
  'rounded-md border border-input bg-background px-3 py-1.5 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring'

export function ModeSelector({ mode, onChange }: ModeSelectorProps) {
  // Changing direction resets the ADO type to Work Item.
  function handleDirectionChange(direction: ConversionDirection) {
    onChange({ direction, type: 'work-item' })
  }

  function handleTypeChange(type: ConversionType) {
    onChange({ ...mode, type })
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={mode.direction}
        onChange={(e) => handleDirectionChange(e.target.value as ConversionDirection)}
        className={SELECT_CLASS}
        aria-label="Direção da conversão"
      >
        {(Object.keys(DIRECTION_LABELS) as ConversionDirection[]).map((direction) => (
          <option key={direction} value={direction}>{DIRECTION_LABELS[direction]}</option>
        ))}
      </select>

      <select
        value={mode.type}
        onChange={(e) => handleTypeChange(e.target.value as ConversionType)}
        className={SELECT_CLASS}
        aria-label="Tipo ADO"
      >
        {(Object.keys(TYPE_LABELS) as ConversionType[]).map((type) => (
          <option key={type} value={type}>{TYPE_LABELS[type]}</option>
        ))}
      </select>
    </div>
  )
}
