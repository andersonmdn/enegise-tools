import { useId, useState } from 'react'
import { CheckCircle2, Download, OctagonX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogContent } from '@/components/ui/dialog'
import { checkExportName, suggestExportName, type ExportResult } from '../edit/export'
import { ENCODING_LABELS } from '../read/decode'
import { formatBytes } from '../read/read-file'

interface ExportDialogProps {
  originalName: string
  /** Resultado já conferido da serialização do documento de trabalho. */
  result: ExportResult
  onDownload: (bytes: Uint8Array, fileName: string) => void
  onCancel: () => void
}

const COUNT = new Intl.NumberFormat('pt-BR')
const LINE_ENDINGS = { crlf: 'CRLF', lf: 'LF', cr: 'CR', mixed: 'mistos', none: 'sem quebras' } as const

/**
 * Confirmação da exportação: nome do novo arquivo e o resultado das conferências. O download só
 * fica disponível quando todas passaram.
 */
export function ExportDialog({ originalName, result, onDownload, onCancel }: ExportDialogProps) {
  const [name, setName] = useState(() => suggestExportName(originalName))
  const nameId = useId()
  const errorId = useId()
  const check = checkExportName(name, originalName)

  return (
    <DialogContent title="Exportar SRD" className="max-h-[calc(100dvh-2rem)] sm:max-w-lg">
      <form
        className="flex min-h-0 flex-col"
        onSubmit={(event) => {
          event.preventDefault()
          if (result.ok && check.ok) onDownload(result.bytes, check.name)
        }}
      >
        <div className="shrink-0 border-b px-4 py-3">
          <h2 className="text-sm font-medium text-ink">Exportar novo arquivo .srd</h2>
          <p className="mt-0.5 text-xs text-ink-muted">
            Gera um arquivo novo neste computador. O original não é alterado e nada é enviado.
          </p>
        </div>

        <div className="min-h-0 space-y-3 overflow-y-auto px-4 py-3">
          <div>
            <label htmlFor={nameId} className="text-xs font-medium text-ink-muted">
              Nome do arquivo
            </label>
            <input
              id={nameId}
              value={name}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={!check.ok}
              aria-describedby={!check.ok ? errorId : undefined}
              spellCheck={false}
              className="focus-ring mt-1 h-9 w-full rounded-md border border-line bg-surface px-2 font-mono text-sm text-ink aria-[invalid=true]:border-danger"
            />
            {!check.ok && (
              <p id={errorId} className="mt-1 text-xs text-danger">
                {check.reason}
              </p>
            )}
          </div>

          {result.ok ? (
            <section aria-label="Conferências da exportação" className="space-y-1.5 text-sm">
              <Check>Serializado a partir do documento de trabalho</Check>
              <Check>Lido de novo pelo parser, com reconstrução idêntica</Check>
              <Check>
                Só {COUNT.format(result.report.diffs.length)}{' '}
                {result.report.diffs.length === 1 ? 'valor de atributo difere' : 'valores de atributos diferem'} do original; o
                resto do texto é idêntico
              </Check>
              <Check>
                {ENCODING_LABELS[result.report.encoding]}, {result.report.bom ? 'com BOM' : 'sem BOM'}, finais de linha{' '}
                {LINE_ENDINGS[result.report.lineEndings.kind]}: iguais ao original
              </Check>
              <p className="pl-6 text-xs text-ink-faint">
                Tamanho: {formatBytes(result.report.bytes)} (original: {formatBytes(result.report.originalBytes)})
              </p>
            </section>
          ) : (
            <p role="alert" className="flex items-start gap-2 rounded-md border border-danger/40 bg-danger/10 p-2 text-sm text-ink">
              <OctagonX aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" />
              <span>
                Exportação bloqueada: {result.reason}. Nenhum arquivo foi gerado.
              </span>
            </p>
          )}

          <p className="text-xs text-warning">
            Exportação experimental. Um arquivo exportado não comprova que o PowerBuilder o aceite: isso depende da validação
            V-01, ainda pendente.
          </p>
        </div>

        <div className="flex shrink-0 justify-end gap-2 border-t px-4 py-3">
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={!result.ok || !check.ok}>
            <Download aria-hidden />
            Baixar arquivo
          </Button>
        </div>
      </form>
    </DialogContent>
  )
}

function Check({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-ink">
      <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0 text-success" />
      <span>{children}</span>
    </p>
  )
}
