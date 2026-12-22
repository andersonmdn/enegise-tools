import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent } from '@/components/ui/dialog'

interface ExpressionDialogProps {
  open: boolean
  /** Banda de destino, para o título. */
  band: string | null
  /** Recusa da operação (por exemplo, caractere não aceito), mostrada sob o campo. */
  error: string | null
  onConfirm: (expression: string) => void
  onCancel: () => void
}

/**
 * Expressão de um Compute novo. Nenhum valor é sugerido: a expressão do modelo nunca é copiada, e
 * o texto informado é gravado como está, sem avaliação.
 */
export function ExpressionDialog({ open, band, error, onConfirm, onCancel }: ExpressionDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      {open && <ExpressionForm band={band} error={error} onConfirm={onConfirm} onCancel={onCancel} />}
    </Dialog>
  )
}

function ExpressionForm({ band, error, onConfirm, onCancel }: Omit<ExpressionDialogProps, 'open'>) {
  const [expression, setExpression] = useState('')
  const fieldId = useId()
  const hintId = useId()
  const empty = expression.trim() === ''
  return (
    <DialogContent title="Novo Compute" className="sm:max-w-lg">
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (!empty) onConfirm(expression)
        }}
      >
        <div className="border-b px-4 py-3">
          <h2 className="text-sm font-medium text-ink">Novo Compute{band ? ` na banda ${band}` : ''}</h2>
          <p id={hintId} className="mt-0.5 text-xs text-ink-muted">
            Informe a expressão do PowerBuilder. Ela é gravada como texto e nunca é avaliada pelo laboratório; nomes de campos
            e de outros objetos não são conferidos.
          </p>
        </div>
        <div className="px-4 py-3">
          <label htmlFor={fieldId} className="text-xs font-medium text-ink-muted">
            Expressão
          </label>
          <textarea
            id={fieldId}
            value={expression}
            onChange={(event) => setExpression(event.target.value)}
            aria-describedby={hintId}
            aria-invalid={error !== null || undefined}
            spellCheck={false}
            rows={4}
            autoFocus
            className="focus-ring mt-1 w-full rounded-md border border-line bg-surface p-2 font-mono text-sm text-ink aria-[invalid=true]:border-danger"
          />
          {error && (
            <p role="alert" className="mt-1 text-xs text-danger">
              {error}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t px-4 py-3">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={empty}>
            Criar Compute
          </Button>
        </div>
      </form>
    </DialogContent>
  )
}
