import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CornerDownLeft, Home, Search } from 'lucide-react'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { AVAILABLE_TOOLS, searchTools, type Tool } from '@/config/tools'
import { cn } from '@/lib/utils'

type Entry = Pick<Tool, 'id' | 'name' | 'description' | 'icon' | 'path'>

const HOME_ENTRY: Entry = {
  id: 'home',
  name: 'Início',
  description: 'Todas as ferramentas',
  icon: Home,
  path: '/',
}

const LIST_ID = 'command-palette-list'
const optionId = (id: string) => `command-palette-${id}`

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Buscar ferramenta">
        <PaletteBody onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

// Separate component so the query resets every time the dialog opens.
function PaletteBody({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)

  const matches = searchTools(query)
  const entries: Entry[] = query.trim()
    ? matches.filter(t => t.status === 'available')
    : [HOME_ENTRY, ...AVAILABLE_TOOLS]
  const planned = matches.filter(t => t.status === 'in-development')
  const active = entries[activeIndex]

  function openEntry(entry: Entry) {
    onClose()
    navigate(entry.path)
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Enter' && active) {
      event.preventDefault()
      openEntry(active)
      return
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!step || entries.length === 0) return
    event.preventDefault()
    setActiveIndex(i => (i + step + entries.length) % entries.length)
  }

  return (
    <>
      <div className="flex h-12 shrink-0 items-center gap-3 border-b px-5">
        <Search size={16} aria-hidden className="shrink-0 text-ink-faint" />
        <input
          role="combobox"
          aria-expanded
          aria-controls={LIST_ID}
          aria-activedescendant={active && optionId(active.id)}
          aria-label="Buscar ferramenta"
          placeholder="Buscar ferramenta"
          value={query}
          onChange={e => {
            setQuery(e.target.value)
            setActiveIndex(0)
          }}
          onKeyDown={handleKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-faint coarse:text-base"
        />
      </div>

      <div className="max-h-[50vh] overflow-y-auto p-2">
        <div id={LIST_ID} role="listbox" aria-label="Ferramentas disponíveis">
          {entries.map((entry, index) => {
            const { id, name, description, icon: Icon } = entry
            const isActive = index === activeIndex
            return (
              <div
                key={id}
                id={optionId(id)}
                role="option"
                aria-selected={isActive}
                onClick={() => openEntry(entry)}
                onMouseMove={() => setActiveIndex(index)}
                className={cn('flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-3 py-2', isActive && 'bg-raised')}
              >
                <Icon size={16} aria-hidden className={cn('shrink-0', isActive ? 'text-accent-ink' : 'text-ink-faint')} />
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink">{name}</span>
                  <span className="block text-xs text-ink-muted">{description}</span>
                </span>
                {isActive && <CornerDownLeft size={14} aria-hidden className="shrink-0 text-ink-faint" />}
              </div>
            )
          })}
        </div>

        {planned.length > 0 && (
          <div className={cn(entries.length > 0 && 'mt-2 border-t pt-2')}>
            <p className="px-3 py-1 text-xs font-medium text-ink-faint">Planejadas, ainda não disponíveis</p>
            <ul>
              {planned.map(({ id, name, icon: Icon }) => (
                <li key={id} className="flex min-h-8 items-center gap-3 px-3 text-ink-faint">
                  <Icon size={16} aria-hidden className="shrink-0" />
                  {name}
                </li>
              ))}
            </ul>
          </div>
        )}

        {query.trim() && matches.length === 0 && (
          <p role="status" className="px-3 py-6 text-center text-ink-muted">
            Nenhuma ferramenta corresponde a “{query.trim()}”.
          </p>
        )}
      </div>
    </>
  )
}
