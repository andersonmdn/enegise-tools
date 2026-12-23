import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Expand, MoveHorizontal, Scan, X, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { bandHeight } from './canvas-model'
import type { LabDocument, LabElement } from '../model/types'
import { toDisplayY, type UnitScale } from '../rendering/units'
import { StaticPaper } from './VisualOutput'
import { MAX_ZOOM, MIN_ZOOM, stepZoom } from './zoom'

const PERCENT = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })
/** Espaço livre ao redor da folha, em pixels de tela. */
const MARGIN = 32

interface PresentationViewProps {
  document: LabDocument
  elementsById: ReadonlyMap<string, LabElement>
  width: number
  scale: UnitScale
  onClose: () => void
}

type Fit = 'width' | 'page' | number

/**
 * Modo apresentação: só o DataWindow, ocupando a janela, sem ferramentas de edição nem dados
 * técnicos. Zoom, ajuste à largura ou à tela, navegação por bandas e tela cheia. Esc sai.
 */
export function PresentationView({ document, elementsById, width, scale, onClose }: PresentationViewProps) {
  const [fit, setFit] = useState<Fit>('width')
  const [area, setArea] = useState({ width: 0, height: 0 })
  const rootRef = useRef<HTMLDivElement>(null)
  const viewportRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)

  const heights = document.bands.map((band) => bandHeight(band, elementsById))
  const height = toDisplayY(scale, heights.reduce((sum, value) => sum + value, 0))
  const byWidth = area.width > 0 ? (area.width - MARGIN * 2) / width : 1
  const byPage = area.height > 0 ? Math.min(byWidth, (area.height - MARGIN * 2) / Math.max(height, 1)) : byWidth
  const clamp = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))
  const zoom = fit === 'width' ? clamp(byWidth) : fit === 'page' ? clamp(byPage) : fit

  useLayoutEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const measure = () => setArea({ width: viewport.clientWidth, height: viewport.clientHeight })
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const opener = globalThis.document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !globalThis.document.fullscreenElement) onClose()
      if (event.key === 'Tab') keepFocusInside(event, rootRef.current)
    }
    globalThis.addEventListener('keydown', onKey)
    return () => {
      globalThis.removeEventListener('keydown', onKey)
      if (globalThis.document.fullscreenElement) void globalThis.document.exitFullscreen?.()
      // Devolve o foco a quem abriu (o botão Apresentar), se ainda estiver na página.
      if (opener?.isConnected) opener.focus()
    }
  }, [onClose])

  function goToBand(id: string) {
    viewportRef.current?.querySelector(`[data-band="${id.replace(/["\\]/g, '')}"]`)?.scrollIntoView?.({ block: 'start', inline: 'nearest' })
  }

  const canFullscreen = typeof HTMLElement !== 'undefined' && typeof HTMLElement.prototype.requestFullscreen === 'function'

  return (
    <div ref={rootRef} role="dialog" aria-modal="true" aria-label="Modo apresentação" className="fixed inset-0 z-50 flex flex-col bg-[#3b4048]">
      <div role="toolbar" aria-label="Apresentação" className="flex shrink-0 flex-wrap items-center gap-1 bg-[#2b2f35] px-3 py-1.5 text-white">
        <Button variant="ghost" size="icon" aria-label="Diminuir zoom" className="text-white hover:bg-white/10" onClick={() => setFit(stepZoom(zoom, -1))}>
          <ZoomOut aria-hidden />
        </Button>
        <span className="w-14 text-center text-sm tabular-nums" aria-live="polite">
          {PERCENT.format(zoom)}
        </span>
        <Button variant="ghost" size="icon" aria-label="Aumentar zoom" className="text-white hover:bg-white/10" onClick={() => setFit(stepZoom(zoom, 1))}>
          <ZoomIn aria-hidden />
        </Button>
        <Button variant="ghost" size="sm" aria-pressed={fit === 'width'} className="text-white hover:bg-white/10" onClick={() => setFit('width')}>
          <MoveHorizontal aria-hidden />
          Largura
        </Button>
        <Button variant="ghost" size="sm" aria-pressed={fit === 'page'} className="text-white hover:bg-white/10" onClick={() => setFit('page')}>
          <Scan aria-hidden />
          Inteiro
        </Button>
        {document.bands.length > 1 && (
          <label className="ml-2 flex items-center gap-1.5 text-sm">
            Banda
            <select
              className="rounded bg-white/10 px-1.5 py-1 text-white [&>option]:text-black"
              aria-label="Ir para a banda"
              value=""
              onChange={(event) => {
                if (event.target.value) goToBand(event.target.value)
              }}
            >
              <option value="" disabled>
                ir para…
              </option>
              {document.bands.map((band) => (
                <option key={band.id} value={band.id}>
                  {band.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="ml-auto flex items-center gap-1">
          {canFullscreen && (
            <Button
              variant="ghost"
              size="sm"
              className="text-white hover:bg-white/10"
              onClick={() => {
                if (globalThis.document.fullscreenElement) void globalThis.document.exitFullscreen?.()
                else void rootRef.current?.requestFullscreen?.().catch(() => undefined)
              }}
            >
              <Expand aria-hidden />
              Tela cheia
            </Button>
          )}
          <Button ref={closeRef} variant="ghost" size="sm" className="text-white hover:bg-white/10" onClick={onClose}>
            <X aria-hidden />
            Sair (Esc)
          </Button>
        </div>
      </div>
      <div ref={viewportRef} data-testid="presentation-viewport" tabIndex={0} className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto w-max" style={{ padding: MARGIN }}>
          <StaticPaper document={document} elementsById={elementsById} width={width} scale={scale} zoom={zoom} variant="present" />
        </div>
      </div>
    </div>
  )
}

const FOCUSABLE = 'button:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'

/** Tab e Shift+Tab circulam só dentro da apresentação (diálogo modal). */
function keepFocusInside(event: KeyboardEvent, root: HTMLElement | null) {
  if (!root) return
  const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)]
  if (items.length === 0) return
  const first = items[0]
  const last = items[items.length - 1]
  const active = globalThis.document.activeElement
  const outside = !root.contains(active)
  if (event.shiftKey && (active === first || outside)) {
    event.preventDefault()
    last.focus()
  } else if (!event.shiftKey && (active === last || outside)) {
    event.preventDefault()
    first.focus()
  }
}
