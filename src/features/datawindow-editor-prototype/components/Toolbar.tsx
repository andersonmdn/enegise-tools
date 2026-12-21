import {
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  ChevronDown,
  ChevronUp,
  Grid3x3,
  LocateFixed,
  MoveHorizontal,
  PanelLeft,
  PanelRight,
  Redo2,
  TextCursorInput,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { MAX_ZOOM, MIN_ZOOM } from '../model'

interface ToolbarProps {
  /** Visualizar keeps only the zoom: grid, panels and selection belong to Layout. */
  isLayout: boolean
  zoom: number
  isFit: boolean
  showGrid: boolean
  showObjects: boolean
  showProperties: boolean
  canCenter: boolean
  onZoomStep: (direction: 1 | -1) => void
  onZoomReset: () => void
  onFit: () => void
  onToggleGrid: () => void
  onToggleObjects: () => void
  onToggleProperties: () => void
  onNavigate: (direction: 1 | -1) => void
  onCenter: () => void
}

/** Shown only to judge the space they will take. They have no behaviour in the prototype. */
const FUTURE: { label: string; icon: LucideIcon }[][] = [
  [
    { label: 'Desfazer', icon: Undo2 },
    { label: 'Refazer', icon: Redo2 },
  ],
  [
    { label: 'Adicionar Text', icon: Type },
    { label: 'Adicionar Column', icon: TextCursorInput },
  ],
  [
    { label: 'Alinhar à esquerda', icon: AlignStartVertical },
    { label: 'Alinhar à direita', icon: AlignEndVertical },
    { label: 'Alinhar ao topo', icon: AlignStartHorizontal },
    { label: 'Alinhar à base', icon: AlignEndHorizontal },
  ],
]

export function Toolbar({ isLayout, zoom, ...props }: ToolbarProps) {
  const percent = Math.round(zoom * 100)
  return (
    <div
      role="toolbar"
      aria-label="Ferramentas do editor"
      className="flex h-10 shrink-0 items-center gap-0.5 overflow-x-auto overflow-y-hidden border-b px-2 [scrollbar-width:none] coarse:h-12"
    >
      {isLayout && (
        <>
          <ToolButton
            id="toggle-objects"
            label="Painel de objetos"
            icon={PanelLeft}
            pressed={props.showObjects}
            onClick={props.onToggleObjects}
          />
          <Divider className="hidden sm:block" />
          <FutureTools />
          <div className="hidden items-center gap-0.5 sm:flex">
            <ToolButton label="Objeto anterior" icon={ChevronUp} onClick={() => props.onNavigate(-1)} />
            <ToolButton label="Próximo objeto" icon={ChevronDown} onClick={() => props.onNavigate(1)} />
            <ToolButton
              label="Centralizar seleção"
              icon={LocateFixed}
              disabled={!props.canCenter}
              onClick={props.onCenter}
            />
          </div>
        </>
      )}

      <div className="min-w-2 flex-1" />

      {isLayout && (
        <>
          <ToolButton label="Grade" icon={Grid3x3} pressed={props.showGrid} onClick={props.onToggleGrid} />
          <Divider />
        </>
      )}
      <ToolButton label="Diminuir zoom" icon={ZoomOut} disabled={zoom <= MIN_ZOOM} onClick={() => props.onZoomStep(-1)} />
      <Tooltip content="Voltar a 100%">
        <Button
          variant="ghost"
          size="sm"
          onClick={props.onZoomReset}
          aria-label={`Zoom ${percent}%, voltar a 100%`}
          className="w-12 px-0 text-xs tabular-nums"
        >
          {percent}%
        </Button>
      </Tooltip>
      <ToolButton label="Aumentar zoom" icon={ZoomIn} disabled={zoom >= MAX_ZOOM} onClick={() => props.onZoomStep(1)} />
      <ToolButton label="Ajustar à largura" icon={MoveHorizontal} pressed={props.isFit} onClick={props.onFit} />
      {isLayout && (
        <>
          <Divider />
          <ToolButton
            id="toggle-properties"
            label="Painel de propriedades"
            icon={PanelRight}
            pressed={props.showProperties}
            onClick={props.onToggleProperties}
          />
        </>
      )}
    </div>
  )
}

/** A disabled button gets no pointer events, so the explanation sits on the group. */
function FutureTools() {
  return (
    <div
      role="group"
      aria-label="Edição, ainda não disponível no protótipo"
      title="Edição: ainda não disponível no protótipo"
      className="hidden items-center gap-0.5 lg:flex"
    >
      {FUTURE.map((tools, index) => (
        <div key={index} className="flex items-center gap-0.5">
          {tools.map(({ label, icon: Icon }) => (
            <Button key={label} variant="ghost" size="icon" disabled aria-label={label}>
              <Icon aria-hidden />
            </Button>
          ))}
          <Divider />
        </div>
      ))}
    </div>
  )
}

interface ToolButtonProps {
  id?: string
  label: string
  icon: LucideIcon
  /** Only for on/off controls. */
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
}

function ToolButton({ id, label, icon: Icon, pressed, disabled, onClick }: ToolButtonProps) {
  return (
    <Tooltip content={label}>
      <Button
        id={id}
        variant="ghost"
        size="icon"
        aria-label={label}
        aria-pressed={pressed}
        disabled={disabled}
        onClick={onClick}
        className={cn(pressed && 'bg-line text-ink hover:bg-line')}
      >
        <Icon aria-hidden />
      </Button>
    </Tooltip>
  )
}

function Divider({ className }: { className?: string }) {
  return <span aria-hidden className={cn('mx-1 h-4 w-px shrink-0 bg-line', className)} />
}
