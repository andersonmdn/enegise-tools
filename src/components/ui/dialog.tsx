import { useRef } from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { cn } from '@/lib/utils'

export const Dialog = DialogPrimitive.Root
export const DialogClose = DialogPrimitive.Close

const PLACEMENT = {
  top: 'inset-x-4 top-4 mx-auto max-w-xl animate-rise-in rounded-xl border sm:top-[14vh]',
  left: 'inset-y-0 left-0 w-[min(304px,86vw)] animate-slide-in border-r',
  /** Área de trabalho ampla: quase toda a janela, até 1400 px de largura e 90% da altura. */
  wide: 'inset-0 m-auto h-[calc(100%-1rem)] w-[calc(100%-1rem)] animate-rise-in rounded-xl border sm:h-[90vh] sm:w-[95vw] sm:max-w-[1400px]',
}

interface DialogContentProps {
  /** Announced by screen readers; not displayed. */
  title: string
  placement?: keyof typeof PLACEMENT
  className?: string
  children: React.ReactNode
}

export function DialogContent({ title, placement = 'top', className, children }: DialogContentProps) {
  // Dialogs here open from shortcuts as well as buttons, so there is no Radix trigger to return focus to.
  const returnFocusTo = useRef<Element | null>(null)

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-40 animate-fade-in bg-black/50" />
      <DialogPrimitive.Content
        aria-describedby={undefined}
        onOpenAutoFocus={() => {
          returnFocusTo.current = document.activeElement
        }}
        onCloseAutoFocus={event => {
          event.preventDefault()
          if (returnFocusTo.current instanceof HTMLElement) returnFocusTo.current.focus()
        }}
        className={cn(
          'fixed z-50 flex flex-col overflow-hidden border-line bg-surface shadow-overlay outline-none',
          PLACEMENT[placement],
          className,
        )}
      >
        <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}
