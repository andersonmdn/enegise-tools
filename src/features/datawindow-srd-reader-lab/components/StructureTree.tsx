import { useEffect, useId, useRef, useState } from 'react'
import { AlertTriangle, EyeOff, HelpCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { elementTitle, kindLabel } from '../model/labels'
import type { LabDocument, LabElement } from '../model/types'
import { selectModeOf, type SelectMode } from './canvas-model'

interface StructureTreeProps {
  document: LabDocument
  elementsById: ReadonlyMap<string, LabElement>
  /** Seleção, sincronizada com o desenho. */
  selectedIds: ReadonlySet<string>
  /** Referência da seleção (foco dos comandos). */
  selectedId: string | null
  /** Muda quando a seleção vem de fora da árvore: rola até o item. */
  revealToken: number
  /** Elementos com aviso ligado a eles. */
  warned: ReadonlySet<string>
  /**
   * Mostra também os itens técnicos (metadados, opções do DataWindow, fonte de dados, grupos,
   * instruções sem desenho). Desligado (padrão), a árvore mostra só bandas e controles visuais.
   * Só muda a lista: o documento e a seleção não mudam.
   */
  technical?: boolean
  onTechnicalChange?: (technical: boolean) => void
  /** Ctrl/Cmd + clique acrescenta ou retira; Shift + clique seleciona o intervalo. */
  onSelect: (id: string, mode: SelectMode) => void
  /**
   * Botão direito (ou tecla de menu) num item: quem recebe decide a seleção e abre o menu, com as
   * mesmas regras do desenho. Sem esta função, vale o menu nativo do navegador.
   */
  onContextMenu?: (id: string, point: { readonly x: number; readonly y: number }) => void
}

interface Section {
  title: string
  rows: readonly Row[]
}

interface Row {
  element: LabElement
  /** Texto do botão quando não é o título do elemento, como o nome de uma banda de grupo. */
  label?: string
  children?: readonly LabElement[]
}

/** Árvore montada a partir do modelo de leitura: nada aqui vem de dados fixos. */
export function StructureTree({
  document,
  elementsById,
  selectedIds,
  selectedId,
  revealToken,
  warned,
  technical = false,
  onTechnicalChange,
  onSelect,
  onContextMenu,
}: StructureTreeProps) {
  const [filter, setFilter] = useState('')
  const filterId = useId()
  const technicalId = useId()
  const listRef = useRef<HTMLDivElement>(null)
  const sections = technical ? buildSections(document, elementsById) : buildVisualSections(document, elementsById)
  const listedIds = new Set(sections.flatMap((section) => section.rows.flatMap((row) => [row.element.id, ...(row.children ?? []).map((child) => child.id)])))
  const term = filter.trim().toLowerCase()
  const matches = (element: LabElement) =>
    term === '' ||
    [element.keyword, element.name, element.caption, kindLabel(element)].some((text) =>
      text?.toLowerCase().includes(term),
    )

  const selected = selectedId ? (elementsById.get(selectedId) ?? null) : null
  const hiddenByFilter = selected !== null && term !== '' && !matches(selected)
  // Selecionado por outro caminho (diagnóstico, campo de dados) e fora da lista simples.
  const hiddenAsTechnical = selected !== null && !technical && !listedIds.has(selected.id)

  useEffect(() => {
    if (!selectedId) return
    listRef.current?.querySelector(`[data-tree-id="${selectedId}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedId, revealToken])

  return (
    <nav aria-label="Estrutura do DataWindow" className="flex min-h-0 flex-col">
      <div className="border-b p-2">
        <label htmlFor={filterId} className="sr-only">
          Filtrar elementos
        </label>
        <input
          id={filterId}
          type="search"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Filtrar por tipo ou nome…"
          spellCheck={false}
          autoComplete="off"
          className="focus-ring h-8 w-full rounded-md border border-line bg-surface px-2 text-sm text-ink placeholder:text-ink-faint coarse:h-11"
        />
        {onTechnicalChange && (
          <label htmlFor={technicalId} className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-muted">
            <input
              id={technicalId}
              type="checkbox"
              checked={technical}
              onChange={(event) => onTechnicalChange(event.target.checked)}
              className="focus-ring size-3.5 accent-[rgb(var(--accent))]"
            />
            Mostrar itens técnicos
          </label>
        )}
        {hiddenByFilter && (
          <p role="note" className="mt-1 text-xs text-ink-muted">
            O elemento selecionado não aparece com este filtro.{' '}
            <button type="button" className="focus-ring rounded text-accent-ink underline" onClick={() => setFilter('')}>
              Limpar filtro
            </button>
          </p>
        )}
        {hiddenAsTechnical && (
          <p role="note" className="mt-1 text-xs text-ink-muted">
            O item selecionado é técnico e não aparece nesta lista.
            {onTechnicalChange && (
              <>
                {' '}
                <button type="button" className="focus-ring rounded text-accent-ink underline" onClick={() => onTechnicalChange(true)}>
                  Mostrar itens técnicos
                </button>
              </>
            )}
          </p>
        )}
      </div>
      <div ref={listRef} className="min-h-0 flex-1 overflow-auto p-2">
        {sections.map((section) => {
          const rows = section.rows
            .map((row) => ({ ...row, children: row.children?.filter(matches) }))
            .filter((row) => matches(row.element) || (row.children?.length ?? 0) > 0)
          if (rows.length === 0) return null
          return (
            <section key={section.title} className="mb-3">
              <h3 className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-ink-faint">{section.title}</h3>
              <ul>
                {rows.map((row) => (
                  <li key={`${row.element.id}-${row.label ?? ''}`}>
                    <TreeButton element={row.element} label={row.label} selectedIds={selectedIds} selectedId={selectedId} warned={warned} onSelect={onSelect} onContextMenu={onContextMenu} />
                    {row.children && row.children.length > 0 && (
                      <ul className="ml-3 border-l pl-1">
                        {row.children.map((child) => (
                          <li key={child.id}>
                            <TreeButton element={child} selectedIds={selectedIds} selectedId={selectedId} warned={warned} onSelect={onSelect} onContextMenu={onContextMenu} />
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </nav>
  )
}

function TreeButton({
  element,
  label,
  selectedIds,
  selectedId,
  warned,
  onSelect,
  onContextMenu,
}: {
  element: LabElement
  label?: string
  selectedIds: ReadonlySet<string>
  selectedId: string | null
  warned: ReadonlySet<string>
  onSelect: (id: string, mode: SelectMode) => void
  onContextMenu?: (id: string, point: { readonly x: number; readonly y: number }) => void
}) {
  const selected = selectedIds.has(element.id)
  const primary = selected && element.id === selectedId && selectedIds.size > 1
  // Tipo sem representação com posição aparece só como área tracejada.
  const mark =
    element.notDrawnReason === null ? null : element.geometry !== null ? 'só a área' : 'não desenhado'
  const uninterpreted = element.category === 'other'
  // Aviso que não é o de "não desenhado", como banda sem altura ou repetida.
  const warning = mark === null && warned.has(element.id)
  return (
    <button
      type="button"
      onClick={(event) => onSelect(element.id, selectModeOf(event))}
      onContextMenu={
        onContextMenu &&
        ((event) => {
          event.preventDefault()
          onContextMenu(element.id, { x: event.clientX, y: event.clientY })
        })
      }
      aria-current={selected ? 'true' : undefined}
      data-tree-id={element.id}
      data-primary={primary ? 'true' : undefined}
      title={primary ? 'Referência da seleção' : undefined}
      className={cn(
        'focus-ring flex w-full items-center gap-2 rounded px-2 py-1 text-left text-sm coarse:py-2',
        selected ? 'bg-accent/15 text-ink' : 'text-ink-muted hover:bg-raised hover:text-ink',
        primary && 'shadow-[inset_3px_0_0_rgb(var(--accent))]',
      )}
    >
      <span className="min-w-0 flex-1 truncate">{label ?? elementTitle(element)}</span>
      {mark && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-warning">
          <EyeOff aria-hidden className="size-3.5" />
          <span>{mark}</span>
        </span>
      )}
      {uninterpreted && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-ink-faint">
          <HelpCircle aria-hidden className="size-3.5" />
          <span>não interpretado</span>
        </span>
      )}
      {warning && (
        <span className="flex shrink-0 items-center gap-1 text-xs text-warning">
          <AlertTriangle aria-hidden className="size-3.5" />
          <span>com aviso</span>
        </span>
      )}
    </button>
  )
}

/** O que o usuário reconhece no desenho: controles desenhados e áreas de tipos sem representação. */
function isVisual(element: LabElement): boolean {
  return element.geometry !== null && (element.category === 'control' || element.category === 'unrepresented')
}

/**
 * Lista simples (modo PO): cada banda existente, na ordem do desenho, com os controles visuais
 * dela. Itens técnicos ficam fora da lista, mas continuam no documento e na exportação.
 */
function buildVisualSections(document: LabDocument, elementsById: ReadonlyMap<string, LabElement>): Section[] {
  const rows: Row[] = document.bands.flatMap((band) => {
    const source = band.sourceId ? elementsById.get(band.sourceId) : undefined
    if (!source) return []
    const children = band.elementIds.map((id) => elementsById.get(id)).filter((e): e is LabElement => !!e && isVisual(e))
    return [{ element: source, label: band.label, children }]
  })
  return [{ title: 'Bandas e controles', rows }]
}

function buildSections(document: LabDocument, elementsById: ReadonlyMap<string, LabElement>): Section[] {
  const byCategory = (...categories: LabElement['category'][]) =>
    document.elements.filter((element) => categories.includes(element.category))
  const inBands = new Set(document.bands.flatMap((band) => band.elementIds))

  const bandRows: Row[] = document.bands.flatMap((band) => {
    const source = band.sourceId ? elementsById.get(band.sourceId) : undefined
    if (!source) return []
    const children = band.elementIds.map((id) => elementsById.get(id)).filter((e): e is LabElement => !!e)
    return [{ element: source, label: band.label, children }]
  })

  const outside = byCategory('control', 'unrepresented').filter((element) => !inBands.has(element.id))
  const tables = byCategory('table').map((table) => ({ element: table, children: table.children }))

  const sections: Section[] = [
    { title: 'Documento', rows: byCategory('metadata', 'document').map((element) => ({ element })) },
    { title: 'Bandas e controles', rows: bandRows },
    { title: 'Controles fora das bandas desenhadas', rows: outside.map((element) => ({ element })) },
    { title: 'Fonte de dados', rows: tables },
    { title: 'Grupos', rows: byCategory('group').map((element) => ({ element })) },
    { title: 'Outras instruções', rows: byCategory('other').map((element) => ({ element })) },
  ]

  // Nenhuma instrução fica fora da árvore, como uma banda repetida.
  const listed = new Set(
    sections.flatMap((section) =>
      section.rows.flatMap((row) => [row.element.id, ...(row.children ?? []).map((child) => child.id)]),
    ),
  )
  const rest = document.elements.filter((element) => !listed.has(element.id))
  if (rest.length > 0) sections.push({ title: 'Instruções sem lugar na estrutura', rows: rest.map((element) => ({ element })) })
  return sections
}
