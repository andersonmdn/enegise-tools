import { parse, print, type SrdItem, type SrdTree } from '@/features/datawindow-editor/syntax'
import type {
  ControlKind,
  ElementCategory,
  Geometry,
  LabAttr,
  LabBand,
  LabDiagnostic,
  LabDocument,
  LabElement,
  LabSource,
} from './types'
import { itemOffsets, LineIndex, treeOffsets, type ItemOffsets } from './source'
import { findAttr, hasHexMarker, integerAttr, readAttr, textAttr, type IntegerRead } from './values'
import { FALLBACK_FONT_POINTS, resolveUnits } from '../rendering/units'

/** Diagnóstico antes de receber a identidade, dada pela ordem final. */
type Pending = Omit<LabDiagnostic, 'id'>

/** Onde ficam as instruções no texto e se essas posições valem para o arquivo. */
interface Locator {
  readonly index: LineIndex
  /** O texto da árvore é o texto decodificado: as posições valem para o arquivo. */
  readonly exact: boolean
}

/**
 * Adaptador experimental: lê a árvore do parser e monta o modelo de leitura da tela.
 * Função pura. Não altera a árvore, não descarta instruções e não inventa valores: o que falta
 * ou não é interpretável fica `null`, com diagnóstico.
 */

const CONTROL_KINDS: readonly ControlKind[] = [
  'text',
  'column',
  'compute',
  'line',
  'rectangle',
  'roundrectangle',
  'ellipse',
  'bitmap',
  'button',
  'groupbox',
]

const MAIN_BANDS = ['header', 'detail', 'summary', 'footer'] as const
const GROUP_BAND = /^(header|trailer)\.(\d+)$/i
/** Camadas do PowerBuilder: posição relativa ao DataWindow inteiro, não a uma banda. */
const LAYERS = ['foreground', 'background']

const BAND_LABELS: Record<string, string> = {
  header: 'Header',
  detail: 'Detail',
  summary: 'Summary',
  footer: 'Footer',
}

/**
 * `source` é o texto decodificado entregue ao parser. As posições de origem só são informadas
 * quando o texto reconstruído da árvore é idêntico a ele.
 */
export function adaptTree(tree: SrdTree, source: string): LabDocument {
  const diagnostics: Pending[] = []
  const printed = print(tree)
  const locator: Locator = { index: new LineIndex(printed), exact: printed === source }
  const offsets = treeOffsets(tree)
  const elements = tree.items.map((item, index) => readElement(item, offsets[index], locator, diagnostics))

  const tableColumns = elements.find((element) => element.category === 'table')?.children ?? []
  const linked = elements.map((element) => linkTableColumn(element, tableColumns))

  const { bands, placed } = buildBands(linked, diagnostics)
  const documentElement = placed.find((element) => element.category === 'document')
  const units = documentElement ? (findAttr(documentElement.attrs, 'units')?.value ?? null) : null

  describeElements(placed, diagnostics)
  addGeneralLimits(printed, placed, documentElement, bands, units, diagnostics)

  const origin: LabSource = locator.exact
    ? { status: 'exact', index: locator.index }
    : { status: 'unavailable', reason: 'o texto reconstruído da árvore não coincide com o texto decodificado' }
  if (!locator.exact) {
    diagnostics.push({
      category: 'lab-limit',
      severity: 'warning',
      message: `Posições de origem indisponíveis: ${origin.status === 'unavailable' ? origin.reason : ''}. Trechos e colunas não são mostrados; as linhas são contadas no texto da árvore`,
      elementId: null,
      line: null,
    })
  }

  return {
    elements: placed,
    bands,
    units,
    contentWidth: contentWidth(placed),
    diagnostics: diagnostics.map((diagnostic, index) => ({ id: `d${index + 1}`, ...diagnostic })),
    source: origin,
  }
}

function spanOf(locator: Locator, start: number, end: number) {
  return locator.exact ? locator.index.span(start, end) : null
}

function readElement(item: SrdItem, offsets: ItemOffsets, locator: Locator, diagnostics: Pending[]): LabElement {
  const attrs =
    item.body.kind === 'attrs'
      ? item.body.attrs.map((attr, index) =>
          readAttr(attr.name, attr.raw, spanOf(locator, offsets.attrs[index].start, offsets.attrs[index].end)),
        )
      : null
  const rawText = item.body.kind === 'raw' ? item.body.text : null
  const lower = item.keyword.toLowerCase()
  const band = findAttr(attrs, 'band')?.value ?? null
  const control = (CONTROL_KINDS as readonly string[]).includes(lower) && band !== null ? (lower as ControlKind) : null

  const base: LabElement = {
    id: item.key,
    keyword: item.keyword,
    category: categoryOf(item, lower, band, control),
    name: textAttr(attrs, 'name'),
    line: locator.index.lineOf(offsets.start),
    span: spanOf(locator, offsets.start, offsets.end),
    attrs,
    rawText,
    control,
    band,
    geometry: null,
    notDrawnReason: null,
    caption: null,
    tableColumnId: null,
    children: [],
  }

  if (base.category === 'table') return { ...base, children: readTableColumns(base, offsets, locator, diagnostics) }
  if (base.category === 'unrepresented') {
    // A área ocupada é mostrada como marcador tracejado, para que a lacuna fique visível.
    const area = readGeometry('rectangle', attrs)
    return {
      ...base,
      geometry: area.ok ? area.value : null,
      notDrawnReason: `tipo ${item.keyword} sem representação visual no laboratório`,
    }
  }
  if (base.category !== 'control') return base

  const geometry = readGeometry(control!, attrs)
  return {
    ...base,
    geometry: geometry.ok ? geometry.value : null,
    notDrawnReason: geometry.ok ? null : geometry.reason,
    caption: captionOf(control!, attrs),
  }
}

function categoryOf(item: SrdItem, lower: string, band: string | null, control: ControlKind | null): ElementCategory {
  if (item.keyword.startsWith('$') || item.keyword.startsWith('HA$') || lower === 'release') return 'metadata'
  if (item.body.kind === 'raw') return 'other'
  if (lower === 'datawindow') return 'document'
  if ((MAIN_BANDS as readonly string[]).includes(lower) || GROUP_BAND.test(lower)) return 'band'
  if (lower === 'group') return 'group'
  if (lower === 'table') return 'table'
  if (control) return 'control'
  if (band !== null) return 'unrepresented'
  return 'other'
}

type GeometryRead = { ok: true; value: Geometry } | { ok: false; reason: string }

function readGeometry(kind: ControlKind, attrs: readonly LabAttr[] | null): GeometryRead {
  const names = kind === 'line' ? ['x1', 'y1', 'x2', 'y2'] : ['x', 'y', 'width', 'height']
  const values = names.map((name) => [name, integerAttr(attrs, name)] as const)
  const problems = values.filter(([, read]) => read.status !== 'ok').map(([name, read]) => describeProblem(name, read))
  if (problems.length > 0) return { ok: false, reason: problems.join('; ') }

  const [a, b, c, d] = values.map(([, read]) => (read as { value: number }).value)
  if (kind === 'line') return { ok: true, value: { kind: 'line', x1: a, y1: b, x2: c, y2: d } }
  return { ok: true, value: { kind: 'box', x: a, y: b, width: c, height: d } }
}

function describeProblem(name: string, read: IntegerRead): string {
  if (read.status === 'missing') return `${name} ausente`
  if (read.status === 'not-integer') {
    return read.reading === 'expression' ? `${name} definido por expressão` : `${name} não é inteiro literal`
  }
  return name
}

function captionOf(kind: ControlKind, attrs: readonly LabAttr[] | null): string | null {
  switch (kind) {
    case 'text':
    case 'button':
    case 'groupbox':
      return textAttr(attrs, 'text')
    case 'column':
      return textAttr(attrs, 'name')
    case 'compute': {
      const expression = findAttr(attrs, 'expression')
      return expression ? expression.value : null
    }
    case 'bitmap':
      return textAttr(attrs, 'filename')
    default:
      return null
  }
}

/**
 * `table(column=(type=... name=...) ...)`. O conteúdo entre parênteses é dividido pelo próprio
 * parser, como se fosse uma instrução `column(...)`: nada de segundo parser.
 */
function readTableColumns(
  table: LabElement,
  offsets: ItemOffsets,
  locator: Locator,
  diagnostics: Pending[],
): LabElement[] {
  const columns = (table.attrs ?? [])
    .map((attr, position) => ({ attr, at: offsets.attrs[position] }))
    .filter(({ attr }) => attr.name.toLowerCase() === 'column')
  return columns.map(({ attr, at }, index) => {
    const id = `${table.id}:c${index + 1}`
    const attrs = splitComposite(attr.raw, at.valueStart, locator)
    const line = locator.index.lineOf(at.start)
    if (!attrs) {
      diagnostics.push({
        category: 'lab-limit',
        severity: 'info',
        message: `Coluna ${index + 1} de table(...) não pôde ser dividida em atributos; o valor é mostrado como está`,
        elementId: id,
        line,
      })
    }
    return {
      id,
      keyword: 'column',
      category: 'table-column',
      name: attrs ? textAttr(attrs, 'name') : null,
      line,
      span: spanOf(locator, at.start, at.end),
      attrs,
      rawText: attrs ? null : attr.raw,
      control: null,
      band: null,
      geometry: null,
      notDrawnReason: null,
      caption: attrs ? textAttr(attrs, 'type') : null,
      tableColumnId: null,
      children: [],
    }
  })
}

/**
 * `valueStart` é onde o valor começa no texto. O texto dividido é `column` + valor, então a
 * instrução auxiliar começa `'column'.length` antes, e os deslocamentos dela valem no arquivo.
 */
function splitComposite(raw: string, valueStart: number, locator: Locator): LabAttr[] | null {
  if (!raw.startsWith('(')) return null
  const keyword = 'column'
  try {
    const { items, tail } = parse(`${keyword}${raw}`)
    if (items.length !== 1 || items[0].lead !== '' || tail !== '' || items[0].body.kind !== 'attrs') return null
    const inner = itemOffsets(items[0], valueStart - keyword.length)
    return items[0].body.attrs.map((attr, index) =>
      readAttr(attr.name, attr.raw, spanOf(locator, inner.attrs[index].start, inner.attrs[index].end)),
    )
  } catch {
    return null
  }
}

/** Column com `id=N` aponta para a N-ésima coluna de `table(...)`, quando ela existe. */
function linkTableColumn(element: LabElement, tableColumns: readonly LabElement[]): LabElement {
  if (element.control !== 'column') return element
  const id = integerAttr(element.attrs, 'id')
  if (id.status !== 'ok') return element
  const column = tableColumns[id.value - 1]
  if (!column) return element
  return { ...element, tableColumnId: column.id, caption: element.caption ?? column.name }
}

interface BandSpec {
  id: string
  label: string
  sourceId: string | null
  height: number | null
}

function buildBands(
  elements: readonly LabElement[],
  diagnostics: Pending[],
): { bands: LabBand[]; placed: LabElement[] } {
  const specs = new Map<string, BandSpec>()

  for (const element of elements) {
    if (element.category === 'band') {
      const id = element.keyword.toLowerCase()
      if (specs.has(id)) {
        diagnostics.push({
          category: 'visual-limit',
          severity: 'warning',
          message: `Banda ${element.keyword} declarada mais de uma vez: a visualização usa a primeira`,
          elementId: element.id,
          line: element.line,
        })
        continue
      }
      const height = integerAttr(element.attrs, 'height')
      specs.set(id, {
        id,
        label: BAND_LABELS[id] ?? groupBandLabel(id),
        sourceId: element.id,
        height: height.status === 'ok' ? height.value : null,
      })
    }
  }

  let order = 0
  for (const element of elements) {
    if (element.category !== 'group') continue
    order++
    const levelRead = integerAttr(element.attrs, 'level')
    const level = levelRead.status === 'ok' ? levelRead.value : order
    if (levelRead.status !== 'ok') {
      diagnostics.push({
        category: 'lab-limit',
        severity: 'info',
        message: `group(...) sem level inteiro: o laboratório usou a ordem no arquivo (${order}) para nomear as bandas`,
        elementId: element.id,
        line: element.line,
      })
    }
    for (const part of ['header', 'trailer'] as const) {
      const id = `${part}.${level}`
      if (specs.has(id)) continue
      const height = integerAttr(element.attrs, `${part}.height`)
      specs.set(id, {
        id,
        label: groupBandLabel(id),
        sourceId: element.id,
        height: height.status === 'ok' ? height.value : null,
      })
    }
  }

  const placed = elements.map((element) => placeInBand(element, specs))
  const bands = sortBands([...specs.values()]).map((spec) => ({
    ...spec,
    elementIds: placed.filter((element) => element.band?.toLowerCase() === spec.id).map((element) => element.id),
  }))

  for (const band of bands) {
    if (band.height === null) {
      diagnostics.push({
        category: 'visual-limit',
        severity: 'warning',
        message: `Banda ${band.label} sem altura em inteiro literal: desenhada só com a extensão dos seus controles`,
        elementId: band.sourceId,
        line: null,
      })
    }
  }
  return { bands, placed }
}

/** Controles cuja banda não existe, ou é uma camada, não são desenhados. */
function placeInBand(element: LabElement, specs: ReadonlyMap<string, BandSpec>): LabElement {
  if (element.geometry === null || element.band === null) return element
  const band = element.band.toLowerCase()
  if (specs.has(band)) return element
  const where = LAYERS.includes(band)
    ? `camada ${band}: posição relativa ao DataWindow inteiro, não desenhada pelo laboratório`
    : `banda ${element.band} não declarada no SRD`
  const reason = element.category === 'unrepresented' ? `${element.notDrawnReason}; ${where}` : where
  return { ...element, geometry: null, notDrawnReason: reason }
}

function groupBandLabel(id: string): string {
  const match = GROUP_BAND.exec(id)
  if (!match) return id
  return `${match[1].toLowerCase() === 'header' ? 'Header' : 'Trailer'} do grupo ${match[2]}`
}

/** Ordem do PowerBuilder: header, cabeçalhos de grupo, detail, rodapés de grupo (do mais interno), summary, footer. */
function sortBands(specs: BandSpec[]): BandSpec[] {
  const rank = (id: string): [number, number] => {
    const group = GROUP_BAND.exec(id)
    if (group) {
      const level = Number(group[2])
      return group[1].toLowerCase() === 'header' ? [1, level] : [3, -level]
    }
    return [{ header: 0, detail: 2, summary: 4, footer: 5 }[id] ?? 6, 0]
  }
  return specs.sort((a, b) => {
    const [ra, la] = rank(a.id)
    const [rb, lb] = rank(b.id)
    return ra - rb || la - lb
  })
}

function describeElements(elements: readonly LabElement[], diagnostics: Pending[]): void {
  for (const element of elements) {
    if (element.category === 'unrepresented') {
      diagnostics.push({
        category: 'visual-limit',
        severity: 'warning',
        message: `${element.keyword}(...) reconhecido pelo parser, sem representação visual no laboratório`,
        elementId: element.id,
        line: element.line,
      })
    } else if (element.category === 'control' && element.notDrawnReason) {
      diagnostics.push({
        category: 'visual-limit',
        severity: 'warning',
        message: `${element.keyword}(...) não desenhado: ${element.notDrawnReason}`,
        elementId: element.id,
        line: element.line,
      })
    } else if (element.category === 'control' && integerAttr(element.attrs, 'font.height').status === 'not-integer') {
      diagnostics.push({
        category: 'visual-limit',
        severity: 'info',
        message: `font.height não é inteiro literal (expressão não avaliada): o texto é desenhado com ${FALLBACK_FONT_POINTS} pt, tamanho de reserva do laboratório`,
        elementId: element.id,
        line: element.line,
      })
    } else if (element.category === 'other') {
      diagnostics.push({
        category: 'lab-limit',
        severity: 'info',
        message: `${element.keyword}(...) preservado pelo parser e não interpretado pelo laboratório`,
        elementId: element.id,
        line: element.line,
      })
    }
  }
}

function addGeneralLimits(
  printed: string,
  elements: readonly LabElement[],
  documentElement: LabElement | undefined,
  bands: readonly LabBand[],
  units: string | null,
  diagnostics: Pending[],
): void {
  const general = (severity: Pending['severity'], message: string, elementId: string | null = null) =>
    diagnostics.push({ category: 'lab-limit', severity, message, elementId, line: null })

  if (!documentElement) general('warning', 'Instrução datawindow(...) não encontrada: unidades e opções gerais desconhecidas')
  if (bands.length === 0) general('warning', 'Nenhuma banda declarada: não há área de desenho')

  general(unitsSeverity(units), unitsMessage(units), documentElement?.id ?? null)
  general('info', 'Cores, fontes e bordas não são reproduzidas (V-04 pendente); o desenho não comprova fidelidade ao PowerBuilder')
  general('info', 'Expressões não são avaliadas e imagens não são carregadas: aparecem como texto')
  if (hasHexMarker(printed)) {
    general(
      'info',
      'Há trechos $$HEX...$$ (exportação HEXASCII): mostrados como estão, sem decodificação (V-05 pendente; decodificação prevista em F2-02)',
    )
    for (const element of elements) {
      const names = (element.attrs ?? []).filter((attr) => hasHexMarker(attr.raw)).map((attr) => attr.name)
      const inRaw = element.rawText !== null && hasHexMarker(element.rawText)
      if (names.length === 0 && !inRaw) continue
      diagnostics.push({
        category: 'lab-limit',
        severity: 'info',
        message: `${element.keyword}(...) tem $$HEX...$$ não decodificado ${names.length > 0 ? `em ${[...new Set(names)].join(', ')}` : 'no conteúdo bruto'}`,
        elementId: element.id,
        line: element.line,
      })
    }
  }
  if (elements.some((element) => element.category === 'control' && findAttr(element.attrs, 'visible')?.value === '0')) {
    general('info', 'Controles com visible="0" aparecem esmaecidos: ficam ocultos na execução')
  }
}

/** A conversão em si fica em `rendering/units.ts`; aqui só se informa como ela se aplica. */
function unitsMessage(units: string | null): string {
  const resolution = resolveUnits(units)
  if (resolution.status === 'missing') {
    return 'datawindow(...) sem units: coordenadas desenhadas como pixels, sem conversão de unidades'
  }
  if (resolution.status === 'unknown') {
    return `units=${units} fora dos valores documentados (0 a 3): coordenadas desenhadas como pixels, sem conversão`
  }
  const basis =
    resolution.kind === 'pbu'
      ? 'relação PBU/pixel da configuração de referência (Windows 96 DPI), não comprovada no PowerBuilder'
      : resolution.kind === 'display-pixels'
        ? 'pixels de tela tomados a 96 DPI (configuração de referência)'
        : 'polegada lógica = 96 pixels CSS'
  return `Coordenadas e font.height convertidas de units=${units} para a tela: ${basis}. Valores gravados continuam nativos (V-03 pendente)`
}

function unitsSeverity(units: string | null): Pending['severity'] {
  return resolveUnits(units).status === 'declared' ? 'info' : 'warning'
}

function contentWidth(elements: readonly LabElement[]): number {
  let width = 0
  for (const { geometry } of elements) {
    if (!geometry) continue
    width = Math.max(width, geometry.kind === 'box' ? geometry.x + geometry.width : Math.max(geometry.x1, geometry.x2))
  }
  return width
}
