import { useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import type { DemoDocument, SectionId } from '../model'
import { ObjectTree } from './ObjectTree'

interface ObjectsPanelProps {
  doc: DemoDocument
  selectedId: string | null
  collapsed: ReadonlySet<SectionId>
  onSelect: (id: string) => void
  onToggle: (section: SectionId) => void
}

/** The search only filters what the tree shows. It never changes the selection. */
export function ObjectsPanel(props: ObjectsPanelProps) {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  function clear() {
    setQuery('')
    inputRef.current?.focus()
  }

  return (
    <>
      <div className="relative shrink-0 border-b p-2">
        <Search
          size={14}
          aria-hidden
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint"
        />
        <Input
          ref={inputRef}
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => {
            if (event.key !== 'Escape' || !query) return
            // Esc clears the search first; only then it reaches the selection.
            event.stopPropagation()
            setQuery('')
          }}
          aria-label="Buscar objeto por nome ou tipo"
          placeholder="Nome ou tipo"
          className="h-8 pl-7 pr-8 text-[13px]"
        />
        {query && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Limpar busca"
            onClick={clear}
            className="absolute right-3 top-1/2 size-6 -translate-y-1/2 coarse:size-9"
          >
            <X aria-hidden />
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <ObjectTree {...props} query={query} />
      </div>
    </>
  )
}
