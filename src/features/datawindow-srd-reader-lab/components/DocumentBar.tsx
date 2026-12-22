import { Download, FileCode2, FolderOpen, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { DocumentStatus } from '../use-editor'

export const LOCAL_NOTICE = 'EDIÇÃO EXPERIMENTAL — PROCESSAMENTO LOCAL — SEM VALIDAÇÃO POWERBUILDER'

const STATUS: Record<DocumentStatus, { label: string; className: string }> = {
  original: { label: 'Original', className: 'border-line text-ink-muted' },
  modified: { label: 'Modificado — alterações não exportadas', className: 'border-warning/50 bg-warning/10 text-warning' },
  exported: { label: 'Exportado', className: 'border-success/50 bg-success/10 text-success' },
}

interface DocumentBarProps {
  fileName: string | null
  status: DocumentStatus | null
  canClose: boolean
  onOpen: () => void
  onClose: () => void
  /** Presente só com documento carregado. */
  onExport?: () => void
}

/** Barra do documento, como a do protótipo: arquivo e estado à esquerda, ações à direita. */
export function DocumentBar({ fileName, status, canClose, onOpen, onClose, onExport }: DocumentBarProps) {
  return (
    <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-b py-1.5 pl-3 pr-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h1 className="sr-only">Editor de SRD</h1>
        <FileCode2 aria-hidden className="size-4 shrink-0 text-ink-faint" />
        <p className="min-w-0 truncate font-mono text-sm font-semibold text-ink">
          {fileName ? (
            <>
              <span className="sr-only">Arquivo aberto: </span>
              {fileName}
            </>
          ) : (
            <span className="font-sans font-normal text-ink-muted">Nenhum arquivo aberto</span>
          )}
        </p>
        {status && (
          <span
            role="status"
            aria-label={`Estado do documento: ${STATUS[status].label}`}
            className={cn('whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-medium', STATUS[status].className)}
          >
            {STATUS[status].label}
          </span>
        )}
        <span className="whitespace-nowrap rounded border border-warning/40 bg-warning/10 px-1.5 py-0.5 text-xs font-medium text-warning">
          Laboratório experimental
        </span>
      </div>
      <p className="order-last w-full text-[11px] font-medium leading-4 text-warning 2xl:order-none 2xl:ml-auto 2xl:w-auto">
        {LOCAL_NOTICE}
      </p>
      <div className="ml-auto flex gap-1.5 2xl:ml-0">
        <Button size="sm" variant={fileName ? 'ghost' : 'primary'} onClick={onOpen}>
          <FolderOpen aria-hidden />
          {fileName ? 'Abrir outro' : 'Abrir arquivo .srd'}
        </Button>
        {onExport && (
          <Button size="sm" variant="primary" onClick={onExport}>
            <Download aria-hidden />
            Exportar .srd
          </Button>
        )}
        <Button size="sm" variant="ghost" onClick={onClose} disabled={!canClose}>
          <X aria-hidden />
          Fechar
        </Button>
      </div>
    </div>
  )
}
