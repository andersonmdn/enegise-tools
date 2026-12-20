import { useState } from 'react'
import { Check, Eye, EyeOff } from 'lucide-react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CopyButton } from '@/components/shared/CopyButton'
import { Button } from '@/components/ui/button'
import type { ConversionMode } from '../types'
import { sanitizePreviewHtml } from './preview-html'

interface OutputPanelProps {
  value: string
  error: string | null
  label: string
  mode: ConversionMode
  justConverted: boolean
}

const PROSE_CLASS = 'prose prose-sm max-w-none p-3 dark:prose-invert'

export function OutputPanel({ value, error, label, mode, justConverted }: OutputPanelProps) {
  const [showPreview, setShowPreview] = useState(false)
  const isHtmlOutput = mode.direction === 'md-to-ado' && mode.type === 'work-item'

  return (
    <div className="flex h-full flex-col">
      <div className="mb-1.5 flex h-9 items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {label}
          </span>
          <span role="status" className="text-xs text-green-600 dark:text-green-400">
            {justConverted && (
              <span className="flex items-center gap-1">
                Convertido
                <Check size={11} aria-hidden />
              </span>
            )}
          </span>
        </div>
        {value && (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowPreview((p) => !p)}
              className="h-6 gap-1 px-2 text-xs text-muted-foreground"
              aria-label={showPreview ? 'Mostrar texto bruto' : 'Mostrar preview'}
            >
              {showPreview ? <EyeOff size={12} /> : <Eye size={12} />}
              {showPreview ? 'Bruto' : 'Preview'}
            </Button>
            <CopyButton text={value} className="h-6 px-2 text-xs" />
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-md border border-input bg-muted/30">
        {error ? (
          <p role="alert" className="p-3 text-sm text-red-600 dark:text-red-400">{error}</p>
        ) : !value ? (
          <p className="p-3 text-sm text-muted-foreground">O resultado aparece aqui</p>
        ) : !showPreview ? (
          <pre className="whitespace-pre-wrap break-words p-3 font-mono text-sm">{value}</pre>
        ) : isHtmlOutput ? (
          <div
            className={PROSE_CLASS}
            dangerouslySetInnerHTML={{ __html: sanitizePreviewHtml(value) }}
          />
        ) : (
          <div className={PROSE_CLASS}>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{value}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  )
}
