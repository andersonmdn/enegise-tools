import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'

interface ConfirmDialogProps {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}

/** Confirmação antes de descartar alterações não exportadas. Cancelar é a ação padrão. */
export function ConfirmDialog({ open, title, message, confirmLabel, onConfirm, onCancel }: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      {open && (
        <DialogContent title={title} className="sm:max-w-md">
          <div className="px-4 py-3">
            <h2 className="text-sm font-medium text-ink">{title}</h2>
            <p className="mt-1 text-sm text-ink-muted">{message}</p>
          </div>
          <div className="flex justify-end gap-2 border-t px-4 py-3">
            <Button variant="secondary" onClick={onCancel} autoFocus>
              Continuar editando
            </Button>
            <Button variant="danger" onClick={onConfirm}>
              {confirmLabel}
            </Button>
          </div>
        </DialogContent>
      )}
    </Dialog>
  )
}
