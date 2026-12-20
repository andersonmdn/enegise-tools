import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CopyButton } from '@/components/shared/CopyButton'
import { SegmentedControl } from '@/components/ui/segmented-control'
import type { ConversionMode } from '../types'
import { ConversionError } from './ConversionError'
import { PanelHeader } from './PanelHeader'
import { sanitizePreviewHtml } from './preview-html'

interface OutputPanelProps {
  value: string
  error: string | null
  label: string
  mode: ConversionMode
  onEditInput: () => void
}

type View = 'code' | 'preview'

const VIEWS: { value: View; label: string }[] = [
  { value: 'code', label: 'Código' },
  { value: 'preview', label: 'Preview' },
]

export function OutputPanel({ value, error, label, mode, onEditInput }: OutputPanelProps) {
  const [view, setView] = useState<View>('code')
  const isHtmlOutput = mode.direction === 'md-to-ado' && mode.type === 'work-item'

  return (
    <div className="flex h-full flex-col">
      <PanelHeader label={label}>
        <SegmentedControl label="Visualização do resultado" value={view} options={VIEWS} onChange={setView} />
        {/* Below lg the page shows its own copy button, next to the tabs. */}
        <CopyButton text={value} className="hidden lg:inline-flex" />
      </PanelHeader>

      <div className="min-h-0 flex-1 overflow-auto px-4 py-4 md:px-6">
        {error ? (
          <ConversionError detail={error} onEditInput={onEditInput} />
        ) : !value ? (
          <p className="text-ink-faint">O resultado aparece aqui</p>
        ) : view === 'code' ? (
          <pre className="code-text whitespace-pre-wrap break-words text-ink">{value}</pre>
        ) : isHtmlOutput ? (
          <div className="document" dangerouslySetInnerHTML={{ __html: sanitizePreviewHtml(value) }} />
        ) : (
          <div className="document">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  )
}
