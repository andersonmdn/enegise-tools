import { useState } from 'react'
import { Search } from 'lucide-react'
import { ToolRow } from '@/components/shared/ToolRow'
import { Input } from '@/components/ui/input'
import {
  AVAILABLE_TOOLS,
  CATEGORY_LABELS,
  PLANNED_TOOLS,
  groupByCategory,
  searchTools,
  type Tool,
} from '@/config/tools'
import { getRecentTools } from '@/lib/recent-tools'

function ToolList({ title, tools }: { title: string; tools: Tool[] }) {
  if (tools.length === 0) return null
  return (
    <section className="mt-8">
      <h2 className="mb-2 font-medium text-ink-muted">{title}</h2>
      <ul className="divide-y rounded-lg border">
        {tools.map(tool => (
          <li key={tool.id}><ToolRow tool={tool} /></li>
        ))}
      </ul>
    </section>
  )
}

function PlannedIndex() {
  return (
    <section className="mt-12">
      <h2 className="font-medium text-ink-muted">Planejadas</h2>
      <div className="mt-4 grid grid-cols-1 gap-8 sm:grid-cols-2 xl:grid-cols-4">
        {groupByCategory(PLANNED_TOOLS).map(({ category, tools }) => (
          <div key={category}>
            <h3 className="border-b pb-2 text-xs font-medium text-ink-faint">{CATEGORY_LABELS[category]}</h3>
            <ul className="mt-3 space-y-3">
              {tools.map(tool => (
                <li key={tool.id}>
                  <p className="text-ink-muted">{tool.name}</p>
                  <p className="text-xs text-ink-faint">{tool.description}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  )
}

export default function HomePage() {
  const [query, setQuery] = useState('')
  const [recentTools] = useState(getRecentTools)

  const isSearching = query.trim().length > 0
  const results = searchTools(query)
  const otherTools = AVAILABLE_TOOLS.filter(tool => !recentTools.includes(tool))

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 md:px-8 md:py-12">
      <h1 className="text-2xl font-semibold tracking-tight text-ink">Ferramentas</h1>
      <p className="mt-1 text-ink-muted">Tudo roda neste navegador. Seu conteúdo não é enviado para servidores.</p>

      <div className="relative mt-6">
        <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
        <Input
          type="search"
          aria-label="Buscar ferramentas"
          placeholder="Buscar por nome ou formato"
          value={query}
          onChange={e => setQuery(e.target.value)}
          className="pl-9"
        />
      </div>

      {isSearching ? (
        <>
          <p role="status" className={results.length > 0 ? 'sr-only' : 'mt-8 text-ink-muted'}>
            {results.length > 0
              ? `Resultados: ${results.length}`
              : `Nenhuma ferramenta corresponde a “${query.trim()}”.`}
          </p>
          <ToolList title="Resultados" tools={results} />
        </>
      ) : (
        <>
          <ToolList title="Continuar" tools={recentTools} />
          <ToolList title="Disponíveis" tools={otherTools} />
          <PlannedIndex />
        </>
      )}
    </div>
  )
}
