import { useState, useEffect } from 'react'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { ToolCard } from '@/components/shared/ToolCard'
import {
  TOOLS,
  CATEGORIES,
  CATEGORY_LABELS,
  searchTools,
  getToolsByCategory,
  type Tool,
} from '@/config/tools'

const RECENTS_KEY = 'recentTools'
const MAX_RECENTS = 5

export function recordToolVisit(toolId: string) {
  try {
    const raw = localStorage.getItem(RECENTS_KEY)
    const existing: string[] = raw ? JSON.parse(raw) : []
    const updated = [toolId, ...existing.filter(id => id !== toolId)].slice(0, MAX_RECENTS)
    localStorage.setItem(RECENTS_KEY, JSON.stringify(updated))
  } catch {
    // localStorage unavailable or corrupted — proceed silently
  }
}

function getRecentTools(): Tool[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY)
    if (!raw) return []
    const ids: string[] = JSON.parse(raw)
    return ids.flatMap(id => TOOLS.filter(t => t.id === id))
  } catch {
    return []
  }
}

export default function HomePage() {
  const [query, setQuery] = useState('')
  const [recentTools, setRecentTools] = useState<Tool[]>([])

  useEffect(() => {
    setRecentTools(getRecentTools())
  }, [])

  const searchResults = query.trim() ? searchTools(query) : []
  const isSearching = query.trim().length > 0

  return (
    <div className="mx-auto max-w-4xl">
      {/* Product header */}
      <div className="mb-8 text-center">
        <div className="mb-3 flex justify-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground font-bold text-lg">
            ET
          </div>
        </div>
        <h1 className="text-3xl font-bold tracking-tight text-foreground">EnergiseTools</h1>
        <p className="mt-2 text-muted-foreground">Hub de ferramentas para produtividade pessoal e desenvolvimento</p>
      </div>

      {/* Search */}
      <div className="relative mb-8">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar ferramentas..."
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {/* Search results */}
      {isSearching && (
        <div className="mb-8">
          <p className="mb-3 text-sm text-muted-foreground">
            {searchResults.length === 0
              ? 'Nenhuma ferramenta encontrada'
              : `${searchResults.length} resultado${searchResults.length !== 1 ? 's' : ''}`}
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {searchResults.map(tool => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </div>
        </div>
      )}

      {/* Recents */}
      {!isSearching && recentTools.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">Recentes</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {recentTools.map(tool => (
              <ToolCard key={tool.id} tool={tool} />
            ))}
          </div>
        </section>
      )}

      {/* By category */}
      {!isSearching && (
        <div className="space-y-8">
          {CATEGORIES.map(category => {
            const tools = getToolsByCategory(category)
            return (
              <section key={category}>
                <h2 className="mb-3 text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                  {CATEGORY_LABELS[category]}
                </h2>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {tools.map(tool => (
                    <ToolCard key={tool.id} tool={tool} />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
