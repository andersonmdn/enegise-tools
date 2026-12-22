import { CheckCircle2, CircleDashed, XCircle } from 'lucide-react'
import { ENCODING_LABELS, type LineEndings } from '../read/decode'
import type { LabDocument } from '../model/types'
import type { LabLoad } from '../read/load'
import { formatBytes } from '../read/read-file'

const COUNT = new Intl.NumberFormat('pt-BR')
const MS = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

function countElements(document: LabDocument): number {
  return document.elements.reduce((total, element) => total + 1 + element.children.length, 0)
}

type StepStatus = 'ok' | 'failed' | 'skipped'

/** Nome, tamanho, codificação e o resultado de cada etapa. Nada do conteúdo é mostrado aqui. */
export function FileSummary({ result }: { result: LabLoad }) {
  const steps = stepsOf(result)
  const decoding = 'decoding' in result ? result.decoding : null

  return (
    <div className="space-y-4 p-4">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        <dt className="text-ink-muted">Arquivo</dt>
        <dd className="break-all text-ink">{result.file.name}</dd>
        <dt className="text-ink-muted">Tamanho</dt>
        <dd className="text-ink">
          {formatBytes(result.file.size)} ({COUNT.format(result.file.size)} bytes)
        </dd>
        <dt className="text-ink-muted">Codificação</dt>
        <dd className="text-ink">{encodingText(result)}</dd>
        <dt className="text-ink-muted">BOM</dt>
        <dd className="text-ink">{bomText(result)}</dd>
        <dt className="text-ink-muted">Quebras de linha</dt>
        <dd className="text-ink">{decoding ? lineEndingsText(decoding.lineEndings) : 'não identificadas'}</dd>
        {decoding && (
          <>
            <dt className="text-ink-muted">Caracteres</dt>
            <dd className="text-ink">{COUNT.format(decoding.characters)}</dd>
          </>
        )}
      </dl>

      <div>
        <h3 className="mb-1 font-medium text-ink">Etapas</h3>
        <ol className="space-y-1">
          {steps.map(([label, status]) => (
            <li key={label} className="flex items-center gap-2 text-sm">
              <StepIcon status={status} />
              <span className="text-ink">{label}</span>
              <span className="text-ink-faint">
                {status === 'ok' ? 'concluída' : status === 'failed' ? 'falhou' : 'não executada'}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {result.status === 'loaded' && (
        <div>
          <h3 className="mb-1 font-medium text-ink">Tempo de cada etapa neste navegador</h3>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
            <dt className="text-ink-muted">Decodificação</dt>
            <dd className="tabular-nums text-ink">{MS.format(result.timings.decode)} ms</dd>
            <dt className="text-ink-muted">Parsing</dt>
            <dd className="tabular-nums text-ink">{MS.format(result.timings.parse)} ms</dd>
            <dt className="text-ink-muted">Montagem da visualização</dt>
            <dd className="tabular-nums text-ink">{MS.format(result.timings.adapt)} ms</dd>
            <dt className="text-ink-muted">Elementos</dt>
            <dd className="tabular-nums text-ink">{COUNT.format(countElements(result.document))}</dd>
            <dt className="text-ink-muted">Posições de origem</dt>
            <dd className="text-ink">
              {result.document.source.status === 'exact'
                ? `exatas (${COUNT.format(result.document.source.index.lineCount)} linhas)`
                : `indisponíveis: ${result.document.source.reason}`}
            </dd>
          </dl>
        </div>
      )}

      <p className="text-xs text-ink-faint">
        Decodificação experimental do laboratório: o BOM define a codificação e é retirado antes do parser; sem BOM,
        só UTF-8. Nada é convertido nem salvo. Não é a atividade F1-06 do plano.
      </p>
    </div>
  )
}

function stepsOf(result: LabLoad): [string, StepStatus][] {
  const order: Record<LabLoad['status'], StepStatus[]> = {
    'read-error': ['failed', 'skipped', 'skipped', 'skipped'],
    'encoding-error': ['ok', 'failed', 'skipped', 'skipped'],
    empty: ['ok', result.status === 'empty' && result.decoding ? 'ok' : 'skipped', 'skipped', 'skipped'],
    'syntax-error': ['ok', 'ok', 'failed', 'skipped'],
    loaded: ['ok', 'ok', 'ok', 'ok'],
  }
  const labels = ['Leitura dos bytes', 'Decodificação', 'Parsing', 'Montagem da visualização']
  return labels.map((label, index) => [label, order[result.status][index]])
}

function encodingText(result: LabLoad): string {
  if (result.status === 'encoding-error') {
    return result.encoding ? `${ENCODING_LABELS[result.encoding]} (recusada)` : 'não suportada'
  }
  if ('decoding' in result && result.decoding) return ENCODING_LABELS[result.decoding.encoding]
  return 'não identificada'
}

function bomText(result: LabLoad): string {
  if (result.status === 'encoding-error') return result.bom ? 'presente' : 'ausente'
  if ('decoding' in result && result.decoding) return result.decoding.bom ? 'presente' : 'ausente'
  return 'não identificado'
}

function lineEndingsText(endings: LineEndings): string {
  const parts = [
    endings.crlf > 0 && `CRLF: ${COUNT.format(endings.crlf)}`,
    endings.lf > 0 && `LF: ${COUNT.format(endings.lf)}`,
    endings.cr > 0 && `CR: ${COUNT.format(endings.cr)}`,
  ].filter(Boolean)
  const kind = { none: 'nenhuma', crlf: 'CRLF', lf: 'LF', cr: 'CR', mixed: 'mistas' }[endings.kind]
  return parts.length > 0 ? `${kind} (${parts.join(', ')})` : kind
}

function StepIcon({ status }: { status: StepStatus }) {
  if (status === 'ok') return <CheckCircle2 aria-hidden className="size-4 text-success" />
  if (status === 'failed') return <XCircle aria-hidden className="size-4 text-danger" />
  return <CircleDashed aria-hidden className="size-4 text-ink-faint" />
}
