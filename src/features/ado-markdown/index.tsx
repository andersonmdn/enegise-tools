import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CopyButton } from '@/components/shared/CopyButton'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { useDebounce } from '@/hooks/useDebounce'
import { recordToolVisit } from '@/lib/recent-tools'
import { cn } from '@/lib/utils'
import { convert } from './converter'
import { InputPanel } from './components/InputPanel'
import { ModeSelector } from './components/ModeSelector'
import { OutputPanel } from './components/OutputPanel'
import { StatusBar } from './components/StatusBar'
import { DEFAULT_MODE, type ConversionMode } from './types'

const DEBOUNCE_MS = 300
const FEEDBACK_MS = 1500

function adoLabel(mode: ConversionMode): string {
  return mode.type === 'work-item' ? 'HTML' : 'ADO Wiki'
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

const TABS: { value: Tab; label: string }[] = [
  { value: 'input', label: 'Entrada' },
  { value: 'output', label: 'Saída' },
]

export default function AdoMarkdownPage() {
  const [mode, setMode] = useState<ConversionMode>(DEFAULT_MODE)
  const [input, setInput] = useState('')
  const [tab, setTab] = useState<Tab>('input')
  const [justConverted, setJustConverted] = useState(false)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // The text survives a mode change. Flushing the debounce on that change means
  // the new mode always converts the current text, never an outdated one.
  const debouncedInput = useDebounce(input, DEBOUNCE_MS, `${mode.direction}/${mode.type}`)

  const result = useMemo(
    () => (input.trim() ? convert(debouncedInput, mode) : { ok: true as const, value: '' }),
    [input, debouncedInput, mode],
  )
  const output = result.ok ? result.value : ''
  const error = result.ok ? null : result.error
  const labels = getLabels(mode)

  useEffect(() => {
    recordToolVisit('ado-markdown')
  }, [])

  useEffect(() => {
    if (!output) return
    setJustConverted(true)
    const timer = setTimeout(() => setJustConverted(false), FEEDBACK_MS)
    return () => clearTimeout(timer)
  }, [output])

  function editInput() {
    // The input may be hidden behind the other tab, and a hidden element can't take focus.
    flushSync(() => setTab('input'))
    inputRef.current?.focus()
  }

  return (
    <div className="flex h-full min-h-[480px] flex-col">
      <PageHeader
        title="Conversor ADO ↔ Markdown"
        description="Converte entre Markdown padrão e os formatos do Azure DevOps"
      >
        <ModeSelector mode={mode} onChange={setMode} />
      </PageHeader>

      <div className="flex shrink-0 items-center justify-between gap-3 border-t px-4 py-2 md:px-6 lg:hidden">
        <SegmentedControl label="Painel visível" value={tab} options={TABS} onChange={setTab} />
        <CopyButton text={output} />
      </div>
      {error && tab === 'input' && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-t bg-danger/10 px-4 py-1 md:px-6 lg:hidden">
          <p className="text-danger">Não foi possível converter</p>
          <Button variant="ghost" size="sm" onClick={() => setTab('output')} className="-mr-3">Ver erro</Button>
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 border-t lg:grid-cols-2 lg:divide-x">
        <section className={cn('min-h-0 min-w-0 lg:block', tab !== 'input' && 'hidden')}>
          <InputPanel
            ref={inputRef}
            value={input}
            onChange={setInput}
            onClear={() => setInput('')}
            label={labels.input}
            placeholder={getPlaceholder(mode)}
          />
        </section>
        <section className={cn('min-h-0 min-w-0 lg:block', tab !== 'output' && 'hidden')}>
          <OutputPanel value={output} error={error} label={labels.output} mode={mode} onEditInput={editInput} />
        </section>
      </div>

      <StatusBar input={input} hasError={error !== null} justConverted={justConverted && !!output} />
    </div>
  )
}
