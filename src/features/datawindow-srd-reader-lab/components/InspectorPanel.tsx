import { AlertTriangle, Info } from 'lucide-react'
import { coverageOf, documentCoverage, EDIT_LABEL, VISUAL_LABEL } from '../model/coverage'
import { fieldOfColumn, type DataField } from '../model/fields'
import { elementTitle } from '../model/labels'
import type { LabBand, LabDocument, LabElement } from '../model/types'
import { findAttr, textAttr } from '../model/values'
import { CONFIDENCE_LABEL, describeColor, resolveBackground, resolveTextColor, type ResolvedColor } from '../rendering/colors'
import { ALIGN_LABEL, BORDER_LABEL, borderKind, fontFace, isFontAvailable, staticInteger, textLook } from '../rendering/typography'
import { POINTS_PER_INCH, CSS_PX_PER_INCH, toDisplayX, toDisplayY, type UnitScale } from '../rendering/units'

const PX = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 })
const PT = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

interface InspectorPanelProps {
  document: LabDocument
  element: LabElement | null
  bands: readonly LabBand[]
  fields: readonly DataField[]
  scale: UnitScale
  /** Quantos elementos estão selecionados (mais de um: só o resumo da referência). */
  count: number
}

/**
 * Consulta simplificada, para quem não conhece a sintaxe SRD: tipo, texto, campo, posição, fonte,
 * cores, formato e visibilidade em linguagem comum. Expressões aparecem só como "dinâmica"; o
 * texto delas fica na área avançada. Somente leitura.
 */
export function InspectorPanel({ document, element, bands, fields, scale, count }: InspectorPanelProps) {
  if (!element) return <DocumentOverview document={document} scale={scale} />
  const coverage = coverageOf(element)
  const band = bands.find((item) => item.elementIds.includes(element.id)) ?? null
  const field = fieldOfColumn(fields, element)
  const geometry = element.geometry
  const box =
    geometry?.kind === 'box'
      ? geometry
      : geometry
        ? { x: Math.min(geometry.x1, geometry.x2), y: Math.min(geometry.y1, geometry.y2), width: Math.abs(geometry.x2 - geometry.x1), height: Math.abs(geometry.y2 - geometry.y1) }
        : null
  const hasText = coverage !== null && !['line', 'rectangle', 'roundrectangle', 'ellipse'].includes(element.control ?? '')
  const look = hasText ? textLook(element, scale) : null
  const available = look?.face.original ? isFontAvailable(look.face.original) : null
  const visible = staticInteger(element, 'visible')
  const format = textAttr(element.attrs, 'format')
  const dynamic = (element.attrs ?? []).filter((attr) => attr.reading === 'expression').map((attr) => attr.name)

  return (
    <div className="space-y-4 p-4 text-sm" data-testid="inspector">
      {count > 1 && <p className="text-ink-muted">{count} elementos selecionados. Abaixo, o último escolhido.</p>}
      <section>
        <h3 className="text-base font-semibold text-ink">{elementTitle(element)}</h3>
        {coverage && (
          <p className="mt-1 text-ink-muted">
            {VISUAL_LABEL[coverage.visual]} · {EDIT_LABEL[coverage.edit]}
          </p>
        )}
      </section>

      <Rows>
        {coverage && <Row label="Tipo">{coverage.label}</Row>}
        {element.caption && element.control === 'text' && <Row label="Texto">{element.caption}</Row>}
        {element.control === 'compute' && <Row label="Conteúdo">Cálculo (expressão não executada)</Row>}
        {field && <Row label="Campo associado">{field.name ?? `campo ${field.index}`}{field.type ? ` · ${field.type}` : ''}</Row>}
        {band && <Row label="Banda">{band.label}</Row>}
        {box && (
          <>
            <Row label="Posição">
              {PX.format(toDisplayX(scale, box.x))} × {PX.format(toDisplayY(scale, box.y))} px
            </Row>
            <Row label="Tamanho">
              {PX.format(toDisplayX(scale, box.width))} × {PX.format(toDisplayY(scale, box.height))} px
            </Row>
          </>
        )}
        {!box && coverage && <Row label="Desenho">{element.notDrawnReason ?? 'sem posição'}</Row>}
        {look && (
          <>
            <Row label="Fonte">
              {look.face.original ?? 'não informada'}
              {look.face.original && available === false && <Note>não instalada neste computador; exibida com {look.face.substitute}</Note>}
            </Row>
            <Row label="Tamanho da fonte">
              {look.font.source === 'fallback' ? `não convertido (${look.font.reason})` : `${PT.format((look.font.exactPx * POINTS_PER_INCH) / CSS_PX_PER_INCH)} pt (${PX.format(look.font.px)} px na tela a 100%)`}
            </Row>
            <Row label="Estilo">{styleText(look)}</Row>
            <Row label="Alinhamento">{ALIGN_LABEL[look.align]}</Row>
            <ColorRow label="Cor do texto" color={resolveTextColor(element)} />
            <BackgroundRow element={element} />
            <Row label="Borda">{BORDER_LABEL[borderKind(element)]}</Row>
          </>
        )}
        {format && <Row label="Formato">{format}</Row>}
        <Row label="Visível">{visible.value === 0 ? 'não (oculto em execução)' : visible.dynamic ? 'depende de uma condição' : 'sim'}</Row>
      </Rows>

      {dynamic.length > 0 && (
        <p className="flex gap-2 rounded-md border border-accent/30 bg-accent/5 p-2 text-ink">
          <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
          <span>
            Propriedades dinâmicas (dependem de condições, não calculadas aqui): {dynamic.join(', ')}. O desenho usa o valor padrão
            declarado. O texto das condições fica em Avançado.
          </span>
        </p>
      )}
      {coverage && coverage.visual !== 'full' && (
        <p className="flex gap-2 rounded-md border border-warning/30 bg-warning/5 p-2 text-ink">
          <AlertTriangle aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>{coverage.limits}</span>
        </p>
      )}
    </div>
  )
}

function styleText(look: ReturnType<typeof textLook>): string {
  const parts = [look.weight !== null && look.weight >= 600 ? 'negrito' : 'normal']
  if (look.italic) parts.push('itálico')
  if (look.underline) parts.push('sublinhado')
  if (look.strikethrough) parts.push('tachado')
  if (look.rotation) parts.push(`girado ${PT.format(look.rotation)}°`)
  return parts.join(', ')
}

function ColorRow({ label, color }: { label: string; color: ResolvedColor }) {
  return (
    <Row label={label}>
      <span className="inline-flex items-center gap-1.5">
        <Swatch css={color.css} />
        {describeColor(color)}
      </span>
      <Note>{CONFIDENCE_LABEL[color.confidence]}</Note>
    </Row>
  )
}

function BackgroundRow({ element }: { element: LabElement }) {
  const background = resolveBackground(element)
  if (background.mode === 'transparent') return <Row label="Fundo">transparente</Row>
  if (background.css === null) return <Row label="Fundo">{background.color.representation === 'transparent' ? 'transparente' : 'sem fundo próprio'}</Row>
  return <ColorRow label="Fundo" color={background.color} />
}

function Swatch({ css }: { css: string | null }) {
  return (
    <span
      aria-hidden
      className="inline-block size-3.5 rounded-sm border border-line-strong"
      style={{ background: css ?? 'repeating-linear-gradient(45deg, #ccc 0 2px, #fff 2px 4px)' }}
    />
  )
}

function Rows({ children }: { children: React.ReactNode }) {
  return <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5">{children}</dl>
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-ink-muted">{label}</dt>
      <dd className="min-w-0 break-words text-ink">{children}</dd>
    </>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <span className="block text-xs text-ink-faint">{children}</span>
}

/** Sem seleção: tamanho, bandas e o que foi ou não representado, em linguagem simples. */
export function DocumentOverview({ document, scale }: { document: LabDocument; scale: UnitScale }) {
  const coverage = documentCoverage(document)
  const dw = document.elements.find((element) => element.category === 'document') ?? null
  const processing = dw ? findAttr(dw.attrs, 'processing')?.value : null
  const faces = new Map<string, string>()
  for (const element of document.elements) {
    if (element.category !== 'control' && element.category !== 'unrepresented') continue
    const face = fontFace(element)
    if (face.original && !faces.has(face.original)) faces.set(face.original, face.substitute)
  }
  const fonts = [...faces].sort(([a], [b]) => a.localeCompare(b)).map(([name, substitute]) => ({ name, substitute, available: isFontAvailable(name) }))
  return (
    <div className="space-y-4 p-4 text-sm" data-testid="document-overview">
      <p className="text-ink-muted">Clique num elemento do desenho para ver as propriedades.</p>
      <Rows>
        <Row label="Bandas">{document.bands.map((band) => band.label).join(', ') || 'nenhuma'}</Row>
        <Row label="Largura do desenho">{PX.format(toDisplayX(scale, document.contentWidth))} px</Row>
        {processing !== null && processing !== undefined && <Row label="Estilo">{processingLabel(processing)}</Row>}
        {fonts.length > 0 && (
          <Row label="Fontes">
            {fonts.map(({ name, substitute, available }) => (
              <span key={name} className="block">
                {name}
                {available === false && <span className="text-warning"> · não instalada; exibida com {substitute}</span>}
              </span>
            ))}
          </Row>
        )}
      </Rows>
      <CoverageTable document={document} />
      {coverage.notInterpreted.length > 0 && (
        <p className="text-ink-muted">Estruturas não interpretadas (sem efeito no desenho): {coverage.notInterpreted.join(', ')}.</p>
      )}
    </div>
  )
}

function processingLabel(value: string): string {
  const known: Record<string, string> = { '0': 'Livre ou tabular (0)', '1': 'Grade (1)', '2': 'Etiqueta (2)', '3': 'Gráfico (3)', '4': 'Crosstab (4)', '5': 'Composto (5)', '6': 'OLE (6)', '7': 'RichText (7)', '8': 'TreeView (8)' }
  return known[value] ?? value
}

/** Elementos do documento por tipo, com o nível de representação. Sem percentuais. */
export function CoverageTable({ document }: { document: LabDocument }) {
  const coverage = documentCoverage(document)
  if (coverage.lines.length === 0) return <p className="text-ink-muted">Nenhum controle desenhável no documento.</p>
  return (
    <table className="w-full text-left text-sm" data-testid="coverage-table">
      <caption className="mb-1 text-left font-medium text-ink">Representação neste documento</caption>
      <thead>
        <tr className="text-xs text-ink-muted">
          <th className="py-1 pr-2 font-medium">Tipo</th>
          <th className="py-1 pr-2 font-medium">Qtd.</th>
          <th className="py-1 font-medium">Visualização</th>
        </tr>
      </thead>
      <tbody>
        {coverage.lines.map((line) => (
          <tr key={line.entry.keyword} className="border-t border-line align-top">
            <td className="py-1 pr-2 text-ink">{line.entry.label}</td>
            <td className="py-1 pr-2 tabular-nums text-ink">{line.count}</td>
            <td className="py-1 text-ink">
              {VISUAL_LABEL[line.entry.visual]}
              {line.notDrawn > 0 && <span className="block text-xs text-warning">{line.notDrawn} sem posição, fora do desenho</span>}
              <span className="block text-xs text-ink-faint">{line.entry.limits}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
