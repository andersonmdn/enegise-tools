import { useEffect, useRef } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { objectsIn, type DemoDocument, type SectionId } from '../model'
import { matchesQuery, OBJECT_KINDS } from '../object-kinds'

interface ObjectTreeProps {
  doc: DemoDocument
  /** Filters by name or type. While it is set, every section with a match stays open. */
  query: string
  selectedId: string | null
  collapsed: ReadonlySet<SectionId>
  onSelect: (id: string) => void
  onToggle: (section: SectionId) => void
}

interface Row {
  id: string
  section: SectionId
  isSection: boolean
}

const ROW = 'focus-ring-inset flex h-7 cursor-default scroll-my-7 items-center gap-1.5 pr-3 coarse:h-11'

function rowColor(selected: boolean): string {
  return selected
    ? 'bg-accent/15 text-ink shadow-[inset_2px_0_0_rgb(var(--accent))]'
    : 'text-ink-muted hover:bg-raised hover:text-ink'
}

export function ObjectTree({ doc, query, selectedId, collapsed, onSelect, onToggle }: ObjectTreeProps) {
  const treeRef = useRef<HTMLDivElement>(null)
  const isFiltering = query.trim() !== ''
  const isExpanded = (id: SectionId) => isFiltering || !collapsed.has(id)
  const results = (id: SectionId) => objectsIn(doc, id).filter(object => matchesQuery(object, query))
  const isShown = ({ id }: { id: SectionId }) => !isFiltering || results(id).length > 0
  const bands = doc.bands.filter(isShown)
  const layers = doc.layers.filter(isShown)

  const rows: Row[] = [...bands, ...layers].flatMap(({ id }) => [
    { id, section: id, isSection: true },
    ...(isExpanded(id) ? results(id).map(object => ({ id: object.name, section: id, isSection: false })) : []),
  ])
  const current = rows.find(row => row.id === selectedId) ?? rows[0]

  // Also when the search changes: clearing it brings back a long list, with the selection out of sight.
  useEffect(() => {
    if (!selectedId) return
    treeRef.current?.querySelector(`[data-tree-id="${selectedId}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [selectedId, query])

  if (rows.length === 0) {
    return (
      <p role="status" className="px-3 py-4 text-xs text-ink-faint">
        Nenhum objeto com esse nome ou tipo.
      </p>
    )
  }

  function goTo(row: Row | undefined) {
    if (!row) return
    onSelect(row.id)
    treeRef.current?.querySelector<HTMLElement>(`[data-tree-id="${row.id}"]`)?.focus()
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const index = rows.indexOf(current)
    const isCollapsed = !isExpanded(current.section)
    switch (event.key) {
      case 'ArrowDown':
        goTo(rows[index + 1])
        break
      case 'ArrowUp':
        goTo(rows[index - 1])
        break
      case 'Home':
        goTo(rows[0])
        break
      case 'End':
        goTo(rows[rows.length - 1])
        break
      case 'ArrowRight':
        if (current.isSection && isCollapsed) onToggle(current.section)
        break
      case 'ArrowLeft':
        if (!current.isSection) goTo(rows.find(row => row.id === current.section))
        else if (!isCollapsed && !isFiltering) onToggle(current.section)
        break
      case 'Enter':
      case ' ':
        onSelect(current.id)
        break
      default:
        return
    }
    event.preventDefault()
  }

  function renderSection({ id, name }: { id: SectionId; name: string }) {
    const objects = results(id)
    const expanded = isExpanded(id)
    const selected = id === selectedId
    return (
      <div key={id} role="none">
        <div
          role="treeitem"
          aria-level={1}
          aria-label={name}
          aria-expanded={expanded}
          aria-selected={selected}
          tabIndex={id === current.id ? 0 : -1}
          data-tree-id={id}
          onClick={() => onSelect(id)}
          onDoubleClick={() => !isFiltering && onToggle(id)}
          className={cn(ROW, 'pl-1 font-medium', rowColor(selected), !selected && 'text-ink')}
        >
          {/* For the mouse only: on the keyboard, the arrows expand and collapse the row itself. */}
          <span
            data-testid={`toggle-${id}`}
            aria-hidden
            onClick={event => {
              event.stopPropagation()
              onToggle(id)
            }}
            onDoubleClick={event => event.stopPropagation()}
            className={cn(
              'flex size-6 items-center justify-center rounded text-ink-faint hover:bg-line hover:text-ink coarse:size-11',
              isFiltering && 'invisible',
            )}
          >
            <ChevronRight size={14} className={cn('transition-transform', expanded && 'rotate-90')} />
          </span>
          {name}
          <span className="ml-auto text-xs font-normal tabular-nums text-ink-faint">{objects.length}</span>
        </div>
        {expanded && (
          <div role="group">
            {objects.map(object => {
              const { icon: Icon, short, label } = OBJECT_KINDS[object.kind]
              const isSelected = object.name === selectedId
              return (
                <div
                  key={object.name}
                  role="treeitem"
                  aria-level={2}
                  aria-label={`${object.name}, ${label}`}
                  aria-selected={isSelected}
                  tabIndex={object.name === current.id ? 0 : -1}
                  data-tree-id={object.name}
                  onClick={() => onSelect(object.name)}
                  className={cn(ROW, 'pl-8', rowColor(isSelected))}
                >
                  <Icon size={14} aria-hidden className="shrink-0 text-ink-faint" />
                  <span className="truncate font-mono text-xs">{object.name}</span>
                  <span className="ml-auto shrink-0 text-[11px] text-ink-faint">{short}</span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  return (
    <div ref={treeRef} role="tree" aria-label="Objetos por banda" onKeyDown={handleKeyDown} className="py-1">
      {bands.map(renderSection)}
      {layers.length > 0 && (
        <p role="none" className="mt-2 border-t px-3 pb-1 pt-2.5 text-xs text-ink-faint">
          Camadas
        </p>
      )}
      {layers.map(renderSection)}
    </div>
  )
}
