import { useEffect, useMemo, useState } from 'react'
import { PageHeader } from '@/components/shared/PageHeader'
import { useDebounce } from '@/hooks/useDebounce'
import { recordToolVisit } from '@/features/home'
import { convert } from './converter'
import { InputPanel } from './components/InputPanel'
import { ModeSelector } from './components/ModeSelector'
import { OutputPanel } from './components/OutputPanel'
import { DEFAULT_MODE, type ConversionMode } from './types'

const DEBOUNCE_MS = 300
const FEEDBACK_MS = 1500

function adoLabel(mode: ConversionMode): string {
  return mode.type === 'work-item' ? 'HTML — Work Item' : 'ADO Wiki'
}

function getLabels(mode: ConversionMode): { input: string; output: string } {
  return mode.direction === 'md-to-ado'
    ? { input: 'Markdown', output: adoLabel(mode) }
    : { input: adoLabel(mode), output: 'Markdown' }
}

function getPlaceholder(mode: ConversionMode): string {
  if (mode.direction === 'md-to-ado') {
    return '# Título\n\nDigite ou cole Markdown aqui...'
  }
  return mode.type === 'work-item'
    ? '<h1>Título</h1>\n<p>Cole o HTML do Work Item aqui...</p>'
    : '# Título\n\nCole o conteúdo do ADO Wiki aqui...'
}

type Tab = 'input' | 'output'

// Holds input state locally; remounted (via key) whenever the mode changes so
// stale text is never converted with the new mode.
function ConverterWorkspace({ mode }: { mode: ConversionMode }) {
  const [input, setInput] = useState('')
  const [tab, setTab] = useState<Tab>('input')
  const [justConverted, setJustConverted] = useState(false)
  const debouncedInput = useDebounce(input, DEBOUNCE_MS)

  const result = useMemo(
    () => (input.trim() ? convert(debouncedInput, mode) : { ok: true as const, value: '' }),
    [input, debouncedInput, mode],
  )
  const output = result.ok ? result.value : ''
  const error = result.ok ? null : result.error

  useEffect(() => {
    if (!output) return
    setJustConverted(true)
    const timer = setTimeout(() => setJustConverted(false), FEEDBACK_MS)
    return () => clearTimeout(timer)
  }, [output])

  const labels = getLabels(mode)
  const showConverted = justConverted && !!output && !error

  const tabClass = (active: boolean) =>
    `flex-1 px-3 py-2 text-sm font-medium ${
      active ? 'border-b-2 border-primary text-foreground' : 'text-muted-foreground'
    }`

  return (
    <>
      <div className="mb-3 flex border-b border-border lg:hidden">
        <button
          type="button"
          aria-pressed={tab === 'input'}
          onClick={() => setTab('input')}
          className={tabClass(tab === 'input')}
        >
          Entrada
        </button>
        <button
          type="button"
          aria-pressed={tab === 'output'}
          onClick={() => setTab('output')}
          className={tabClass(tab === 'output')}
        >
          Saída
        </button>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
        <div className={`h-[60vh] min-h-0 lg:h-full ${tab === 'input' ? '' : 'hidden lg:block'}`}>
          <InputPanel
            value={input}
            onChange={setInput}
            onClear={() => setInput('')}
            label={labels.input}
            placeholder={getPlaceholder(mode)}
          />
        </div>
        <div className={`h-[60vh] min-h-0 lg:h-full ${tab === 'output' ? '' : 'hidden lg:block'}`}>
          <OutputPanel
            value={output}
            error={error}
            label={labels.output}
            mode={mode}
            justConverted={showConverted}
          />
        </div>
      </div>
    </>
  )
}

export default function AdoMarkdownPage() {
  const [mode, setMode] = useState<ConversionMode>(DEFAULT_MODE)

  useEffect(() => {
    recordToolVisit('ado-markdown')
  }, [])

  return (
    <div className="flex h-full flex-col">
      <PageHeader
        title="Conversor ADO ↔ Markdown"
        description="Converte entre Markdown padrão e os formatos do Azure DevOps"
      />
      <div className="mb-3">
        <ModeSelector mode={mode} onChange={setMode} />
      </div>
      <ConverterWorkspace key={`${mode.direction}/${mode.type}`} mode={mode} />
    </div>
  )
}
