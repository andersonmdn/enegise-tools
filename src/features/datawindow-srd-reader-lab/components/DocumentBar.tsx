import { Download, FileCode2, FolderOpen, ImageDown, MonitorPlay, PencilRuler, Printer, X, Eye, CircleHelp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { DocumentStatus } from '../use-editor'
import { BETA_VERSION, versionLabel } from './beta'

export type WorkspaceMode = 'view' | 'edit'

export const LOCAL_NOTICE = 'EDIÇÃO EXPERIMENTAL — PROCESSAMENTO LOCAL — SEM VALIDAÇÃO POWERBUILDER'
export const VIEW_NOTICE = 'Processamento local: o arquivo não é enviado'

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
  onHelp: () => void
  /** Abre "Sobre esta versão" (versão, build e notas). */
  onAbout: () => void
  /** Presente só com documento carregado. */
  onExport?: () => void
  mode?: WorkspaceMode
  onModeChange?: (mode: WorkspaceMode) => void
  onPresent?: () => void
  onImage?: () => void
  onPrint?: () => void
}

/**
 * Barra do documento: ferramenta e versão Beta, arquivo, modo (Visualizar ou Editar, este
 * experimental) e as ações. A visualização é o caminho principal; a exportação de SRD aparece só
 * no modo de edição.
 */
export function DocumentBar(props: DocumentBarProps) {
  const { fileName, status, canClose, onOpen, onClose, onHelp, onAbout, onExport, mode, onModeChange, onPresent, onImage, onPrint } = props
  const editing = mode === 'edit'
  return (
    <div className="flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-b py-1.5 pl-3 pr-3">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h1 className="text-sm font-semibold text-ink">DataWindow Editor</h1>
        <button
          type="button"
          onClick={onAbout}
          data-testid="beta-version"
          title={`${versionLabel()} — sobre esta versão`}
          aria-label={`${versionLabel()}: sobre esta versão`}
          className="focus-ring -ml-1 rounded px-1 py-0.5 text-[11px] font-medium text-ink-faint hover:bg-raised hover:text-ink"
        >
          <span className="font-semibold uppercase tracking-wide text-accent">Beta</span> <span className="tabular-nums">{BETA_VERSION}</span>
        </button>
        <span aria-hidden className="h-4 w-px bg-line" />
        <FileCode2 aria-hidden className="size-4 shrink-0 text-ink-faint" />
        <p className="min-w-0 max-w-[40ch] truncate font-mono text-sm text-ink">
          {fileName ? (
            <>
              <span className="sr-only">Arquivo aberto: </span>
              {fileName}
            </>
          ) : (
            <span className="font-sans text-ink-muted">Nenhum arquivo aberto</span>
          )}
        </p>
        {status && editing && (
          <span
            role="status"
            aria-label={`Estado do documento: ${STATUS[status].label}`}
            className={cn('whitespace-nowrap rounded border px-1.5 py-0.5 text-xs font-medium', STATUS[status].className)}
          >
            {STATUS[status].label}
          </span>
        )}
        {mode && onModeChange && (
          <div role="group" aria-label="Modo" className="flex rounded-md border border-line p-0.5">
            <ModeButton active={!editing} icon={Eye} label="Visualizar" onClick={() => onModeChange('view')} />
            <ModeButton active={editing} icon={PencilRuler} label="Editar (experimental)" onClick={() => onModeChange('edit')} />
          </div>
        )}
      </div>
      <p className={cn('order-last w-full text-[11px] font-medium leading-4 2xl:order-none 2xl:ml-auto 2xl:w-auto', editing ? 'text-warning' : 'text-ink-muted')}>
        {editing ? LOCAL_NOTICE : VIEW_NOTICE}
      </p>
      <div className="ml-auto flex flex-wrap gap-1.5 2xl:ml-0">
        {onPresent && (
          <Button size="sm" variant="primary" onClick={onPresent}>
            <MonitorPlay aria-hidden />
            Apresentar
          </Button>
        )}
        {onImage && (
          <Button size="sm" variant="ghost" onClick={onImage}>
            <ImageDown aria-hidden />
            Imagem PNG
          </Button>
        )}
        {onPrint && (
          <Button size="sm" variant="ghost" onClick={onPrint}>
            <Printer aria-hidden />
            Imprimir
          </Button>
        )}
        {onExport && editing && (
          <Button size="sm" variant="ghost" onClick={onExport}>
            <Download aria-hidden />
            Exportar .srd
          </Button>
        )}
        <Button size="sm" variant={fileName ? 'ghost' : 'primary'} onClick={onOpen}>
          <FolderOpen aria-hidden />
          {fileName ? 'Abrir outro' : 'Abrir arquivo .srd'}
        </Button>
        <Button size="sm" variant="ghost" onClick={onHelp}>
          <CircleHelp aria-hidden />
          Ajuda
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose} disabled={!canClose}>
          <X aria-hidden />
          Fechar
        </Button>
      </div>
    </div>
  )
}

function ModeButton({ active, icon: Icon, label, onClick }: { active: boolean; icon: typeof Eye; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'focus-ring flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors coarse:py-2',
        active ? 'bg-accent/15 text-ink' : 'text-ink-muted hover:bg-raised hover:text-ink',
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      {label}
    </button>
  )
}
