import {
  ChevronDown,
  ChevronUp,
  Grid3x3,
  LocateFixed,
  MoveHorizontal,
  PanelLeft,
  PanelRight,
  Redo2,
  Undo2,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { MAX_ZOOM, MIN_ZOOM } from './zoom'

interface EditorToolbarProps {
  zoom: number
  isFit: boolean
  showGrid: boolean
  showTree: boolean
  showDetails: boolean
  canUndo: boolean
  canRedo: boolean
  undoLabel: string | null
  redoLabel: string | null
  canCenter: boolean
  onUndo: () => void
  onRedo: () => void
  onZoomStep: (direction: 1 | -1) => void
  onZoomReset: () => void
  onFit: () => void
  onToggleGrid: () => void
  onToggleTree: () => void
  onToggleDetails: () => void
  onNavigate: (direction: 1 | -1) => void
  onCenter: () => void
  /** Visualizar: sem desfazer, refazer nem grade. */
  readOnly?: boolean
  /** Bandas para "ir para"; vazia esconde o seletor. */
  bands?: readonly { readonly id: string; readonly label: string }[]
  onGoToBand?: (id: string) => void
}

const PERCENT = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })

/** Barra de ferramentas do protótipo, agora com Desfazer e Refazer funcionando. */
export function EditorToolbar(props: EditorToolbarProps) {
  const { zoom } = props
  return (
    <div
      role="toolbar"
      aria-label="Ferramentas do editor"
      className="flex h-10 shrink-0 items-center gap-0.5 overflow-x-auto overflow-y-hidden border-b px-2 [scrollbar-width:none] coarse:h-12"
    >
      <ToolButton label="Estrutura" icon={PanelLeft} pressed={props.showTree} onClick={props.onToggleTree} />
      {!props.readOnly && (
        <>
      <Divider />
      <ToolButton
        label="Desfazer"
        title={props.undoLabel ? `Desfazer: ${props.undoLabel} (Ctrl+Z)` : 'Nada a desfazer'}
        icon={Undo2}
        disabled={!props.canUndo}
        onClick={props.onUndo}
      />
      <ToolButton
        label="Refazer"
        title={props.redoLabel ? `Refazer: ${props.redoLabel} (Ctrl+Y)` : 'Nada a refazer'}
        icon={Redo2}
        disabled={!props.canRedo}
        onClick={props.onRedo}
      />
        </>
      )}
      <Divider />
      <ToolButton label="Objeto anterior" icon={ChevronUp} onClick={() => props.onNavigate(-1)} />
      <ToolButton label="Próximo objeto" icon={ChevronDown} onClick={() => props.onNavigate(1)} />
      <ToolButton label="Centralizar seleção" icon={LocateFixed} disabled={!props.canCenter} onClick={props.onCenter} />
      {props.bands && props.bands.length > 1 && props.onGoToBand && (
        <label className="ml-1 flex shrink-0 items-center gap-1 text-xs text-ink-muted">
          Banda
          <select
            aria-label="Ir para a banda"
            className="focus-ring rounded border border-line bg-surface px-1 py-0.5 text-xs text-ink"
            value=""
            onChange={(event) => {
              if (event.target.value) props.onGoToBand!(event.target.value)
            }}
          >
            <option value="" disabled>
              ir para…
            </option>
            {props.bands.map((band) => (
              <option key={band.id} value={band.id}>
                {band.label}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="min-w-2 flex-1" />

      {!props.readOnly && (
        <>
          <ToolButton label="Grade" icon={Grid3x3} pressed={props.showGrid} onClick={props.onToggleGrid} />
          <Divider />
        </>
      )}
      <ToolButton label="Reduzir zoom" icon={ZoomOut} disabled={zoom <= MIN_ZOOM} onClick={() => props.onZoomStep(-1)} />
      <Button
        variant="ghost"
        size="sm"
        onClick={props.onZoomReset}
        title="Voltar a 100%"
        aria-label={`Zoom ${PERCENT.format(zoom)}, voltar a 100%`}
        className="w-14 px-0 text-xs tabular-nums"
      >
        <output aria-label="Zoom">{PERCENT.format(zoom)}</output>
      </Button>
      <ToolButton label="Ampliar zoom" icon={ZoomIn} disabled={zoom >= MAX_ZOOM} onClick={() => props.onZoomStep(1)} />
      <ToolButton label="Ajustar à largura" icon={MoveHorizontal} pressed={props.isFit} onClick={props.onFit} />
      <span className="hidden w-14 text-[11px] text-ink-faint md:inline">{props.isFit ? 'automático' : 'manual'}</span>
      <Divider />
      <ToolButton label="Detalhes" icon={PanelRight} pressed={props.showDetails} onClick={props.onToggleDetails} />
    </div>
  )
}

interface ToolButtonProps {
  label: string
  title?: string
  icon: LucideIcon
  /** Só para controles liga/desliga. */
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
}

function ToolButton({ label, title, icon: Icon, pressed, disabled, onClick }: ToolButtonProps) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={title ?? label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(pressed && 'bg-line text-ink hover:bg-line')}
    >
      <Icon aria-hidden />
    </Button>
  )
}

function Divider() {
  return <span aria-hidden className="mx-1 h-4 w-px shrink-0 bg-line" />
}
