import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { cn } from '@/lib/utils'

/** Durante o arraste: nada é selecionado e o cursor de redimensionar vale na página toda. */
const DRAG_CLASSES = ['select-none', 'cursor-col-resize'] as const

interface PanelResizerProps {
  /** Nome acessível, ex.: "Redimensionar a estrutura". */
  label: string
  /** Id do painel controlado (`aria-controls`). */
  controls?: string
  /** Lado do painel em relação ao divisor: arrastar para fora dele aumenta a largura. */
  side: 'left' | 'right'
  value: number
  min: number
  max: number
  onChange: (width: number) => void
  /** Passo das setas, em pixels; com Shift, `largeStep`. */
  step?: number
  largeStep?: number
  className?: string
}

/**
 * Divisor vertical arrastável entre um painel lateral e o conteúdo central (padrão WAI-ARIA
 * "window splitter"). Ponteiro (mouse, toque, caneta) com captura: o arraste continua mesmo fora
 * do divisor e termina ao soltar ou cancelar. Teclado: setas ajustam, Shift acelera, Home e End vão
 * aos limites. Só informa a largura desejada; quem usa decide os limites e guarda o valor.
 */
export function PanelResizer({ label, controls, side, value, min, max, onChange, step = 16, largeStep = 64, className }: PanelResizerProps) {
  const drag = useRef<{ readonly pointer: number; readonly startX: number; readonly startWidth: number } | null>(null)
  const [dragging, setDragging] = useState(false)
  const clamp = (width: number) => Math.round(Math.min(max, Math.max(min, width)))
  // Para a direita do divisor, o painel da esquerda cresce; o da direita encolhe.
  const direction = side === 'left' ? 1 : -1

  // Desmontado no meio do arraste (painel fechado, área estreitada): a página não fica sem seleção.
  useEffect(() => () => globalThis.document.body.classList.remove(...DRAG_CLASSES), [])

  function end(event: PointerEvent<HTMLDivElement>) {
    if (!drag.current || drag.current.pointer !== event.pointerId) return
    drag.current = null
    setDragging(false)
    globalThis.document.body.classList.remove(...DRAG_CLASSES)
    try {
      if (event.currentTarget.hasPointerCapture?.(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    } catch {
      /* ponteiro já liberado */
    }
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    // Um arraste por vez: um segundo dedo ou ponteiro não troca a origem.
    if (event.button !== 0 || drag.current) return
    // Sem seleção de texto nem foco/seleção no desenho durante o arraste.
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.focus({ preventScroll: true })
    // Captura quando o navegador permite (ponteiro já inativo lança NotFoundError): sem ela, o
    // arraste ainda termina no soltar sobre o divisor.
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      /* segue sem captura */
    }
    drag.current = { pointer: event.pointerId, startX: event.clientX, startWidth: value }
    setDragging(true)
    globalThis.document.body.classList.add(...DRAG_CLASSES)
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current
    if (!current || current.pointer !== event.pointerId) return
    // Botão solto fora do alcance (sem captura, o pointerup pode não chegar): encerra aqui.
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      end(event)
      return
    }
    const next = clamp(current.startWidth + direction * (event.clientX - current.startX))
    if (next !== value) onChange(next)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const amount = event.shiftKey ? largeStep : step
    let next: number | null = null
    if (event.key === 'ArrowLeft') next = value - direction * amount
    else if (event.key === 'ArrowRight') next = value + direction * amount
    else if (event.key === 'Home') next = min
    else if (event.key === 'End') next = max
    if (next === null) return
    event.preventDefault()
    // Não sobe para os atalhos do editor (setas movem controles no desenho).
    event.stopPropagation()
    const clamped = clamp(next)
    if (clamped !== value) onChange(clamped)
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-controls={controls}
      aria-valuenow={Math.round(value)}
      aria-valuemin={Math.round(min)}
      aria-valuemax={Math.round(max)}
      tabIndex={0}
      data-dragging={dragging || undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      onKeyDown={onKeyDown}
      onDoubleClick={(event) => event.stopPropagation()}
      className={cn(
        // Faixa de interação de 9 px sobre a borda; a linha visível tem 1 px e acende no hover, no foco e no arraste.
        'group relative z-20 -mx-1 w-[9px] shrink-0 cursor-col-resize touch-none select-none outline-none coarse:-mx-2 coarse:w-[17px]',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line transition-[width,background-color] duration-100',
          'group-hover:w-[3px] group-hover:bg-accent/60 group-focus-visible:w-[3px] group-focus-visible:bg-accent-ink',
          dragging && 'w-[3px] bg-accent',
        )}
      />
    </div>
  )
}
