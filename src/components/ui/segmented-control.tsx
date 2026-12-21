import { useId } from 'react'
import { cn } from '@/lib/utils'

interface SegmentedControlProps<T extends string> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}

/** Choice between two or three options. Native radios provide the keyboard behaviour. */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: SegmentedControlProps<T>) {
  const name = useId()

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex shrink-0 rounded-md border border-line bg-frame p-0.5', className)}
    >
      {options.map(option => (
        <label key={option.value} className="relative flex flex-1 cursor-pointer">
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={option.value === value}
            onChange={() => onChange(option.value)}
            className="peer absolute inset-0 cursor-pointer appearance-none rounded"
          />
          <span className="pointer-events-none relative flex h-[26px] w-full items-center justify-center whitespace-nowrap rounded border border-transparent px-3 text-sm font-medium text-ink-muted transition-colors peer-checked:border-line peer-checked:bg-surface dark:peer-checked:bg-raised peer-checked:text-ink peer-hover:text-ink peer-focus-visible:ring-2 peer-focus-visible:ring-accent-ink coarse:h-10">
            {option.label}
          </span>
        </label>
      ))}
    </div>
  )
}
