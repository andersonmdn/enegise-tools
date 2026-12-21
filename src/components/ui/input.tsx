import * as React from 'react'

import { cn } from '@/lib/utils'

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      className={cn(
        'h-9 w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink outline-none transition-colors placeholder:text-ink-faint focus-visible:border-accent-ink focus-visible:ring-1 focus-visible:ring-accent-ink disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-danger coarse:h-11 coarse:text-base',
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
)
Input.displayName = 'Input'

export { Input }
