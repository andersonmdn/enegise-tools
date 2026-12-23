import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Download, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogContent } from '@/components/ui/dialog'
import { downloadBlob, imageFileName } from '../edit/download'
import type { LabDocument, LabElement } from '../model/types'
import { snapshotPng } from '../rendering/snapshot'
import type { UnitScale } from '../rendering/units'
import { DesignCanvas } from './DesignCanvas'

const NOOP = () => {}
const NONE: ReadonlySet<string> = new Set()
const PERCENT = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })

interface PaperProps {
  document: LabDocument
  elementsById: ReadonlyMap<string, LabElement>
  /** Largura da folha em pixels CSS a 100%. */
  width: number
  scale: UnitScale
  zoom: number
}

/** A folha sem nada do editor: sem seleção, réguas, grade nem controles invisíveis. */
export function StaticPaper({ document, elementsById, width, scale, zoom, variant = 'export' }: PaperProps & { variant?: 'export' | 'present' }) {
  return (
    <DesignCanvas
      document={document}
      elementsById={elementsById}
      width={width}
      scale={scale}
      zoom={zoom}
      showGrid={false}
      selectedIds={NONE}
      primaryId={null}
      tool={null}
      variant={variant}
      readOnly
      onSelect={NOOP}
      onSelectArea={NOOP}
      onGeometries={NOOP}
      onCreate={NOOP}
      onMoveToBand={NOOP}
    />
  )
}

interface ImageDialogProps extends Omit<PaperProps, 'zoom'> {
  fileName: string
  /** Zoom atual da tela, oferecido como uma das escalas. */
  currentZoom: number
  onClose: () => void
}

type Phase = { readonly kind: 'idle' } | { readonly kind: 'working' } | { readonly kind: 'done'; readonly note: string } | { readonly kind: 'failed'; readonly reason: string }

/**
 * Exportar imagem: o DataWindow inteiro (não só a parte visível), desenhado fora da tela na escala
 * escolhida e baixado como PNG. Nada sai da aba.
 */
export function ImageExportDialog({ document, elementsById, width, scale, fileName, currentZoom, onClose }: ImageDialogProps) {
  const choices = [
    { value: 1, label: 'Tamanho real (100%)' },
    { value: 2, label: 'Alta resolução (200%)' },
    ...(Math.abs(currentZoom - 1) > 0.01 && Math.abs(currentZoom - 2) > 0.01 ? [{ value: currentZoom, label: `Zoom atual (${PERCENT.format(currentZoom)})` }] : []),
  ]
  const [ratio, setRatio] = useState(1)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const stageRef = useRef<HTMLDivElement>(null)
  const name = imageFileName(fileName, 'png')

  useEffect(() => {
    if (phase.kind !== 'working') return
    let cancelled = false
    const paper = stageRef.current?.querySelector<HTMLElement>('[data-testid="design-paper"]')
    if (!paper) {
      setPhase({ kind: 'failed', reason: 'o desenho não pôde ser preparado' })
      return
    }
    void snapshotPng(paper, ratio).then((result) => {
      if (cancelled) return
      if (!result.ok) {
        setPhase({ kind: 'failed', reason: result.reason })
        return
      }
      try {
        downloadBlob(result.blob, name)
      } catch {
        setPhase({ kind: 'failed', reason: 'o navegador não permitiu baixar o arquivo' })
        return
      }
      const pixels = `${Math.floor(result.size.width * result.size.ratio)} × ${Math.floor(result.size.height * result.size.ratio)} pixels`
      setPhase({
        kind: 'done',
        note: result.size.reduced ? `Imagem gerada com ${pixels}; a escala foi reduzida para caber no limite do navegador.` : `Imagem gerada com ${pixels}.`,
      })
    })
    return () => {
      cancelled = true
    }
  }, [phase.kind, ratio, name])

  return (
    <DialogContent title="Exportar imagem" className="sm:max-w-md">
      <div className="space-y-3 px-4 py-3 text-sm">
        <h2 className="font-medium text-ink">Exportar imagem PNG</h2>
        <p className="text-ink-muted">
          Gera uma imagem do DataWindow inteiro, sem as ferramentas do editor. A imagem é criada neste navegador e baixada por você;
          nada é enviado.
        </p>
        <fieldset className="space-y-1.5" disabled={phase.kind === 'working'}>
          <legend className="mb-1 text-ink">Escala</legend>
          {choices.map((choice) => (
            <label key={choice.label} className="flex items-center gap-2 text-ink">
              <input type="radio" name="png-scale" checked={Math.abs(ratio - choice.value) < 0.001} onChange={() => setRatio(choice.value)} />
              {choice.label}
            </label>
          ))}
        </fieldset>
        <p className="text-xs text-ink-faint">Arquivo: {name}</p>
        {phase.kind === 'done' && (
          <p role="status" className="text-success">
            {phase.note}
          </p>
        )}
        {phase.kind === 'failed' && (
          <p role="alert" className="text-danger">
            Não foi possível gerar a imagem: {phase.reason}.
          </p>
        )}
      </div>
      <div className="flex justify-end gap-2 border-t px-4 py-3">
        <Button variant="ghost" onClick={onClose}>
          Fechar
        </Button>
        <Button variant="primary" disabled={phase.kind === 'working'} onClick={() => setPhase({ kind: 'working' })}>
          {phase.kind === 'working' ? <Loader2 aria-hidden className="animate-spin" /> : <Download aria-hidden />}
          Gerar PNG
        </Button>
      </div>
      {phase.kind === 'working' && (
        // Fora da tela, mas medido e pintado pelo navegador.
        <div ref={stageRef} aria-hidden inert className="pointer-events-none fixed left-[-100000px] top-0">
          <StaticPaper document={document} elementsById={elementsById} width={width} scale={scale} zoom={1} />
        </div>
      )}
    </DialogContent>
  )
}

/** Largura útil, em pixels CSS, de uma página A4 em paisagem com margens de 10 mm. */
const PRINT_WIDTH = Math.floor(((297 - 20) / 25.4) * 96)

/**
 * Impressão pelo navegador (inclusive "Salvar como PDF"): a folha é posta fora da aplicação, só
 * para a impressão, reduzida para caber na largura da página e nunca ampliada.
 */
export function PrintStage({ document, elementsById, width, scale, onDone }: Omit<PaperProps, 'zoom'> & { onDone: () => void }) {
  const zoom = Math.min(1, PRINT_WIDTH / width)
  useLayoutEffect(() => {
    const finish = () => onDone()
    globalThis.addEventListener('afterprint', finish)
    // Depois de montar e pintar a folha de impressão.
    let fallback: ReturnType<typeof setTimeout> | undefined
    const timer = setTimeout(() => {
      if (typeof globalThis.print === 'function') globalThis.print()
      // Reserva para navegador que não avisa o fim da impressão: no Chromium, `print()` só volta
      // depois de fechar a janela de impressão.
      fallback = setTimeout(finish, 1000)
    }, 50)
    return () => {
      clearTimeout(timer)
      clearTimeout(fallback)
      globalThis.removeEventListener('afterprint', finish)
    }
  }, [onDone])
  return createPortal(
    <div className="dw-print-root" data-testid="print-stage" aria-hidden inert>
      <style>{PRINT_CSS}</style>
      <StaticPaper document={document} elementsById={elementsById} width={width} scale={scale} zoom={zoom} />
    </div>,
    globalThis.document.body,
  )
}

const PRINT_CSS = `
@media screen { .dw-print-root { position: fixed; left: -100000px; top: 0; } }
@media print {
  @page { size: A4 landscape; margin: 10mm; }
  body > *:not(.dw-print-root) { display: none !important; }
  .dw-print-root { display: block; }
  .dw-print-root * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`

