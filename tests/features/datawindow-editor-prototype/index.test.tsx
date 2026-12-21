import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TooltipProvider } from '@/components/ui/tooltip'
import DataWindowEditorPrototype from '@/features/datawindow-editor-prototype'
import { DEMO_DOCUMENT } from '@/features/datawindow-editor-prototype/demo-document'
import { DEMO_ESTOQUE } from '@/features/datawindow-editor-prototype/demo-estoque'
import { DEMO_FREEFORM } from '@/features/datawindow-editor-prototype/demo-freeform'
import { DEMO_VENDAS } from '@/features/datawindow-editor-prototype/demo-vendas'
import { SCENARIOS } from '@/features/datawindow-editor-prototype/scenarios'

/** Widths that jsdom cannot compute. 0 means not measured, which is treated as a wide screen. */
let viewportWidth = 0
let workspaceWidth = 0
let windowWidth = 1600

function renderPage() {
  render(<TooltipProvider><DataWindowEditorPrototype /></TooltipProvider>)
}

const canvas = () => screen.getByRole('region', { name: 'Canvas' })
const properties = () => screen.getByRole('region', { name: 'Propriedades' })
const onCanvas = (name: string) => within(canvas()).getByRole('button', { name })
const inTree = (name: string) => screen.getByRole('treeitem', { name })
const tool = (name: string | RegExp) => screen.getByRole('button', { name })
const zoomLabel = () => tool(/^Zoom/).textContent

describe('DataWindow Editor visual prototype', () => {
  beforeEach(() => {
    viewportWidth = 0
    workspaceWidth = 0
    windowWidth = 1600
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: windowWidth >= Number(query.match(/min-width: (\d+)/)?.[1]),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) {
      return this.matches('section') ? viewportWidth : workspaceWidth
    })
    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('shows the document, the permanent notice and every object in both places', () => {
    renderPage()
    expect(screen.getByRole('heading', { level: 1, name: 'dw_demo_pedidos' })).toBeInTheDocument()
    expect(
      screen.getByText('PROTÓTIPO VISUAL — DADOS FICTÍCIOS — SEM VALIDAÇÃO POWERBUILDER'),
    ).toBeInTheDocument()

    const { objects, bands, layers } = DEMO_DOCUMENT
    expect(within(canvas()).getAllByRole('button')).toHaveLength(objects.length + bands.length)
    expect(screen.getAllByRole('treeitem')).toHaveLength(objects.length + bands.length + layers.length)
    expect(new Set(objects.map(o => o.kind)).size).toBe(6)
  })

  it('has no save, import or export action, and disables editing', () => {
    renderPage()
    expect(screen.queryByRole('button', { name: /salvar|importar|exportar/i })).not.toBeInTheDocument()
    for (const button of within(screen.getByRole('group', { name: /^Edição/ })).getAllByRole('button')) {
      expect(button).toBeDisabled()
    }
    expect(within(properties()).queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('selects in the tree what is clicked on the canvas', async () => {
    renderPage()
    await userEvent.click(onCanvas('Column descricao'))
    expect(onCanvas('Column descricao')).toHaveAttribute('aria-pressed', 'true')
    expect(inTree('descricao, Column')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('descricao')
  })

  it('selects on the canvas what is clicked in the tree', async () => {
    renderPage()
    await userEvent.click(inTree('c_total, Computed Field'))
    expect(onCanvas('Computed Field c_total')).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(inTree('l_total, Line'))
    expect(onCanvas('Line l_total')).toHaveAttribute('aria-pressed', 'true')
    expect(onCanvas('Computed Field c_total')).toHaveAttribute('aria-pressed', 'false')
  })

  it('clears the selection with Esc and with a click on the empty canvas', async () => {
    renderPage()
    await userEvent.click(onCanvas('Text titulo_t'))
    await userEvent.keyboard('{Escape}')
    expect(screen.getByRole('status')).toHaveTextContent('Nenhum objeto selecionado')

    await userEvent.click(onCanvas('Text titulo_t'))
    await userEvent.click(canvas())
    expect(screen.getByRole('status')).toHaveTextContent('Nenhum objeto selecionado')
  })

  it('collapses and expands a band without selecting it', async () => {
    renderPage()
    await userEvent.click(screen.getByTestId('toggle-detail'))
    expect(inTree('Detail')).toHaveAttribute('aria-expanded', 'false')
    expect(inTree('Detail')).toHaveAttribute('aria-selected', 'false')
    expect(screen.queryByRole('treeitem', { name: 'descricao, Column' })).not.toBeInTheDocument()
    expect(onCanvas('Column descricao')).toBeInTheDocument()

    await userEvent.click(screen.getByTestId('toggle-detail'))
    expect(inTree('descricao, Column')).toBeInTheDocument()
  })

  it('reopens a collapsed band when one of its objects is selected on the canvas', async () => {
    renderPage()
    await userEvent.click(screen.getByTestId('toggle-detail'))
    await userEvent.click(onCanvas('Column descricao'))
    expect(inTree('descricao, Column')).toHaveAttribute('aria-selected', 'true')
  })

  it('walks the tree with the keyboard', async () => {
    renderPage()
    await userEvent.click(inTree('Footer'))
    await userEvent.keyboard('{ArrowDown}')
    expect(inTree('l_rodape, Line')).toHaveFocus()
    expect(onCanvas('Line l_rodape')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(inTree('Footer')).toHaveFocus()
    expect(inTree('Footer')).toHaveAttribute('aria-expanded', 'false')
    await userEvent.keyboard('{ArrowRight}')
    expect(inTree('Footer')).toHaveAttribute('aria-expanded', 'true')
  })

  it('moves between objects from the toolbar', async () => {
    renderPage()
    await userEvent.click(onCanvas('Banda Detail'))
    await userEvent.click(tool('Próximo objeto'))
    expect(onCanvas('Column codigo')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(tool('Objeto anterior'))
    expect(onCanvas('Text entregue_t')).toHaveAttribute('aria-pressed', 'true')
  })

  it('updates the properties for each kind of selection', async () => {
    renderPage()
    const panel = within(properties())
    expect(panel.getByRole('heading', { name: 'dw_demo_pedidos' })).toBeInTheDocument()

    await userEvent.click(onCanvas('Text titulo_t'))
    expect(panel.getByText('Relação de pedidos')).toBeInTheDocument()
    expect(panel.getByText('Negrito')).toBeInTheDocument()

    await userEvent.click(onCanvas('Column quantidade'))
    expect(panel.getByText('EditMask')).toBeInTheDocument()
    expect(panel.getByText('#,##0')).toBeInTheDocument()
    expect(panel.queryByText('Relação de pedidos')).not.toBeInTheDocument()

    await userEvent.click(onCanvas('Computed Field c_valor_item'))
    expect(panel.getByText('quantidade * valor_unitario')).toBeInTheDocument()

    await userEvent.click(onCanvas('Banda Summary'))
    expect(panel.getByRole('heading', { name: 'Summary' })).toBeInTheDocument()
    expect(panel.getByText('Cor de fundo')).toBeInTheDocument()
  })

  it('zooms in steps, returns to 100% and stops at the limits', async () => {
    renderPage()
    expect(zoomLabel()).toBe('100%')
    await userEvent.click(tool('Aumentar zoom'))
    expect(zoomLabel()).toBe('110%')
    await userEvent.click(tool(/^Zoom/))
    expect(zoomLabel()).toBe('100%')
    for (let i = 0; i < 4; i++) await userEvent.click(tool('Diminuir zoom'))
    expect(zoomLabel()).toBe('25%')
    expect(tool('Diminuir zoom')).toBeDisabled()
  })

  it('fits the paper to the available width', async () => {
    viewportWidth = 600
    renderPage()
    // It starts readable, with scroll. Fitted: (600 - 32 margin - 102 band strip and ruler) / 820 of paper.
    expect(zoomLabel()).toBe('75%')
    expect(tool('Ajustar à largura')).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(tool('Ajustar à largura'))
    expect(zoomLabel()).toBe('56%')
    expect(tool('Ajustar à largura')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(tool('Aumentar zoom'))
    expect(tool('Ajustar à largura')).toHaveAttribute('aria-pressed', 'false')
    expect(zoomLabel()).toBe('75%')
    await userEvent.click(tool('Ajustar à largura'))
    expect(zoomLabel()).toBe('56%')
  })

  it('shows and hides the grid', async () => {
    renderPage()
    expect(screen.getByTestId('canvas-grid')).toBeInTheDocument()
    await userEvent.click(tool('Grade'))
    expect(screen.queryByTestId('canvas-grid')).not.toBeInTheDocument()
    expect(tool('Grade')).toHaveAttribute('aria-pressed', 'false')
  })

  it('shows and hides the side panels, keeping the selection', async () => {
    renderPage()
    await userEvent.click(onCanvas('Column codigo'))
    await userEvent.click(tool('Painel de objetos'))
    await userEvent.click(tool('Painel de propriedades'))
    expect(screen.queryByRole('tree')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Propriedades' })).not.toBeInTheDocument()
    await userEvent.click(tool('Painel de objetos'))
    expect(inTree('codigo, Column')).toHaveAttribute('aria-selected', 'true')
  })

  it('repeats the detail in Visualizar and removes the design aids', async () => {
    renderPage()
    expect(within(canvas()).queryByText('Grampeador de mesa')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('radio', { name: 'Visualizar' }))
    expect(within(canvas()).getByText('Grampeador de mesa')).toBeInTheDocument()
    expect(within(canvas()).queryAllByRole('button')).toHaveLength(0)
    expect(screen.queryByTestId('canvas-grid')).not.toBeInTheDocument()
    expect(within(screen.getByRole('toolbar')).getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual([
      'Diminuir zoom',
      'Zoom 100%, voltar a 100%',
      'Aumentar zoom',
      'Ajustar à largura',
    ])
  })

  describe('document switch', () => {
    async function open(name: string) {
      await userEvent.click(screen.getByRole('button', { name: /^Exemplo aberto/ }))
      await userEvent.click(screen.getByRole('radio', { name: new RegExp(`^${name},`) }))
    }

    it('lists every scenario in the catalog, as fictitious, with its type and size', async () => {
      renderPage()
      await userEvent.click(screen.getByRole('button', { name: /^Exemplo aberto/ }))
      const catalog = screen.getByRole('dialog', { name: 'Cenários demonstrativos' })
      expect(within(catalog).getByText(/inteiramente fictícios/)).toBeInTheDocument()
      const cards = within(catalog).getAllByRole('radio')
      expect(cards).toHaveLength(SCENARIOS.length)
      for (const [index, doc] of SCENARIOS.entries()) {
        expect(cards[index]).toHaveTextContent(doc.title)
        expect(cards[index]).toHaveTextContent(doc.style)
        expect(cards[index]).toHaveTextContent(`${doc.objects.length} objetos`)
      }
      expect(within(catalog).getByRole('radio', { name: /^dw_demo_pedidos,/ })).toHaveAttribute('aria-checked', 'true')
      expect(within(catalog).getByRole('radio', { name: /^dw_demo_pedidos,/ })).toHaveFocus()
      await userEvent.keyboard('{ArrowDown}')
      expect(within(catalog).getByRole('radio', { name: /^dw_demo_estoque,/ })).toHaveFocus()
      await userEvent.keyboard('{Escape}')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('dw_demo_pedidos')
    })

    it.each(SCENARIOS.map(doc => [doc.name, doc] as const))('loads %s with all its objects and bands', async (name, doc) => {
      renderPage()
      await open(name)
      expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument()
      expect(within(canvas()).getAllByRole('button')).toHaveLength(doc.objects.length + doc.bands.length)
      expect(screen.getAllByRole('treeitem')).toHaveLength(doc.objects.length + doc.bands.length + doc.layers.length)
      for (const band of doc.bands) expect(onCanvas(`Banda ${band.name}`)).toBeInTheDocument()
    })

    it('opens the Freeform example and starts without a selection', async () => {
      renderPage()
      await userEvent.click(onCanvas('Column descricao'))
      await open('dw_demo_ficha')
      expect(screen.getByRole('heading', { level: 1, name: 'dw_demo_ficha' })).toBeInTheDocument()
      expect(screen.getByRole('status')).toHaveTextContent('Nenhum objeto selecionado')
      expect(within(canvas()).getAllByRole('button')).toHaveLength(
        DEMO_FREEFORM.objects.length + DEMO_FREEFORM.bands.length,
      )
      await userEvent.click(onCanvas('GroupBox gb_aquisicao'))
      expect(within(properties()).getByText('Aquisição')).toBeInTheDocument()

      await open('dw_demo_pedidos')
      expect(onCanvas('Column quantidade')).toBeInTheDocument()
    })
  })

  describe('scenarios', () => {
    async function open(name: string) {
      await userEvent.click(screen.getByRole('button', { name: /^Exemplo aberto/ }))
      await userEvent.click(screen.getByRole('radio', { name: new RegExp(`^${name},`) }))
    }

    it('shows the group bands in Layout and repeats them per group in Visualizar', async () => {
      renderPage()
      await open('dw_demo_vendas')
      expect(screen.getAllByTestId('band-ruler')).toHaveLength(DEMO_VENDAS.bands.length)

      await userEvent.click(onCanvas('Banda Header.1'))
      const panel = within(properties())
      expect(panel.getByText('Cabeçalho de grupo')).toBeInTheDocument()
      expect(panel.getByText('regiao')).toBeInTheDocument()

      await userEvent.click(screen.getByRole('radio', { name: 'Visualizar' }))
      const groups = DEMO_VENDAS.groups!
      const paper = screen.getByTestId('preview-paper')
      expect(paper.querySelectorAll('[data-preview-band="group-header"]')).toHaveLength(groups.length)
      expect(paper.querySelectorAll('[data-preview-band="group-trailer"]')).toHaveLength(groups.length)
      expect(paper.querySelectorAll('[data-preview-band="detail"]')).toHaveLength(DEMO_VENDAS.rows.length)
      for (const group of groups) {
        expect(within(paper).getByText(group.values.c_subtotal_t)).toBeInTheDocument()
      }
      expect(screen.getByRole('status')).toHaveTextContent(`em ${groups.length} grupos`)
    })

    it('draws the controls by type, without making them work', async () => {
      renderPage()
      await open('dw_demo_controles')
      expect(within(onCanvas('Column ex_radio')).getByText('Baixa')).toBeInTheDocument()
      expect(within(onCanvas('Column ex_checkbox')).getByText('Opção marcada')).toBeInTheDocument()

      await userEvent.click(onCanvas('Button ex_button'))
      const panel = within(properties())
      expect(panel.getByText('Nenhuma no protótipo')).toBeInTheDocument()
      // A click selects the Button; it opens nothing.
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

      await userEvent.click(onCanvas('Picture ex_picture'))
      expect(panel.getByText('imagem_exemplo.bmp')).toBeInTheDocument()
      expect(panel.getByText(/Nenhuma imagem é carregada/)).toBeInTheDocument()
      expect(document.querySelectorAll('img')).toHaveLength(0)

      await userEvent.click(onCanvas('Column ex_dddw'))
      expect(panel.getByText('DropDownDataWindow')).toBeInTheDocument()
      expect(panel.getByText('Não simulada no protótipo')).toBeInTheDocument()

      await userEvent.click(onCanvas('Column ex_radio'))
      expect(panel.getByText('Baixa · Média · Alta')).toBeInTheDocument()
    })

    it('finds a column by its edit style', async () => {
      renderPage()
      await open('dw_demo_controles')
      await userEvent.type(screen.getByRole('textbox', { name: /^Buscar objeto/ }), 'radiobuttons')
      const rows = screen.getAllByRole('treeitem').map(row => row.getAttribute('aria-label'))
      expect(rows).toEqual(['Detail', 'ex_radio, Column'])
    })

    it('loads a large tabular list with two-line headings and a highlighted column', async () => {
      renderPage()
      await open('dw_demo_estoque')
      expect(DEMO_ESTOQUE.objects.length).toBeGreaterThanOrEqual(40)
      expect(within(onCanvas('Text saldo_t')).getByText(/Saldo\s+atual/)).toBeInTheDocument()
      await userEvent.click(onCanvas('Rectangle r_destaque_saldo'))
      expect(within(properties()).getByText('#fff6d8')).toBeInTheDocument()
    })
  })

  describe('canvas', () => {
    it('draws eight handles around the selected object only', async () => {
      renderPage()
      expect(screen.queryAllByTestId('selection-handle')).toHaveLength(0)
      await userEvent.click(onCanvas('Column descricao'))
      expect(within(onCanvas('Column descricao')).getAllByTestId('selection-handle')).toHaveLength(8)
      expect(screen.getAllByTestId('selection-handle')).toHaveLength(8)
    })

    it('keeps one object in the tab order and moves with the arrows', async () => {
      renderPage()
      const tabbable = within(canvas())
        .getAllByRole('button')
        .filter(button => button.dataset.canvasId && button.tabIndex === 0 && !button.ariaLabel?.startsWith('Banda'))
      expect(tabbable).toHaveLength(1)

      await userEvent.click(onCanvas('Column codigo'))
      expect(onCanvas('Column codigo')).toHaveFocus()
      await userEvent.keyboard('{ArrowDown}')
      expect(onCanvas('Column descricao')).toHaveAttribute('aria-pressed', 'true')
      expect(onCanvas('Column descricao')).toHaveFocus()
      expect(onCanvas('Column descricao')).toHaveAttribute('tabindex', '0')
      expect(onCanvas('Column codigo')).toHaveAttribute('tabindex', '-1')
      await userEvent.keyboard('{ArrowUp}')
      expect(onCanvas('Column codigo')).toHaveFocus()
      expect(inTree('codigo, Column')).toHaveAttribute('aria-selected', 'true')
    })

    it('zooms with Ctrl and the mouse wheel, and leaves the plain wheel to the scroll', () => {
      renderPage()
      fireEvent.wheel(canvas(), { deltaY: -100 })
      expect(zoomLabel()).toBe('100%')
      // Small touchpad deltas add up before a step.
      fireEvent.wheel(canvas(), { deltaY: -20, ctrlKey: true })
      expect(zoomLabel()).toBe('100%')
      fireEvent.wheel(canvas(), { deltaY: 20, ctrlKey: true })
      fireEvent.wheel(canvas(), { deltaY: -100, ctrlKey: true })
      expect(zoomLabel()).toBe('110%')
      fireEvent.wheel(canvas(), { deltaY: 100, ctrlKey: true })
      fireEvent.wheel(canvas(), { deltaY: 100, ctrlKey: true })
      expect(zoomLabel()).toBe('90%')
    })

    it('has a ruler per band, and drops it on narrow canvases', () => {
      renderPage()
      expect(screen.getAllByTestId('band-ruler')).toHaveLength(DEMO_DOCUMENT.bands.length)
      cleanup()
      viewportWidth = 360
      renderPage()
      expect(screen.queryAllByTestId('band-ruler')).toHaveLength(0)
    })
  })

  describe('search', () => {
    const search = () => screen.getByRole('textbox', { name: /^Buscar objeto/ })
    const rows = () => screen.queryAllByRole('treeitem').map(row => row.getAttribute('aria-label'))

    it('filters by name, ignoring accents, and keeps only the bands with results', async () => {
      renderPage()
      await userEvent.type(search(), 'código')
      expect(rows()).toEqual(['Header', 'codigo_t, Text', 'Detail', 'codigo, Column'])
    })

    it('filters by type', async () => {
      renderPage()
      await userEvent.type(search(), 'line')
      expect(rows()).toEqual(['Detail', 'l_item, Line', 'Summary', 'l_total, Line', 'Footer', 'l_rodape, Line'])
    })

    it('says when nothing matches', async () => {
      renderPage()
      await userEvent.type(search(), 'xyz')
      expect(rows()).toEqual([])
      expect(screen.getByText('Nenhum objeto com esse nome ou tipo.')).toBeInTheDocument()
    })

    it('keeps the selection and the collapsed bands when searching and clearing', async () => {
      renderPage()
      await userEvent.click(screen.getByTestId('toggle-footer'))
      await userEvent.click(onCanvas('Column descricao'))
      await userEvent.type(search(), 'rodape')
      expect(rows()).toEqual(['Footer', 'l_rodape, Line', 'rodape_t, Text'])
      expect(onCanvas('Column descricao')).toHaveAttribute('aria-pressed', 'true')

      await userEvent.click(screen.getByRole('button', { name: 'Limpar busca' }))
      expect(inTree('descricao, Column')).toHaveAttribute('aria-selected', 'true')
      expect(inTree('Footer')).toHaveAttribute('aria-expanded', 'false')
    })

    it('clears the search with Esc without clearing the selection', async () => {
      renderPage()
      await userEvent.click(onCanvas('Column descricao'))
      await userEvent.type(search(), 'rodape{Escape}')
      expect(search()).toHaveValue('')
      expect(onCanvas('Column descricao')).toHaveAttribute('aria-pressed', 'true')
    })
  })

  describe('available width', () => {
    it('docks only the objects when both panels would squeeze the canvas', async () => {
      workspaceWidth = 1093
      renderPage()
      expect(screen.getByRole('tree')).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Propriedades' })).not.toBeInTheDocument()

      await userEvent.click(tool('Painel de propriedades'))
      expect(within(properties()).getByRole('button', { name: 'Fechar propriedades' })).toBeInTheDocument()
      expect(screen.getByRole('tree')).toBeInTheDocument()
    })

    it('floats one panel at a time when narrow, and Esc closes it before the selection', async () => {
      workspaceWidth = 751
      renderPage()
      expect(screen.queryByRole('tree')).not.toBeInTheDocument()

      await userEvent.click(onCanvas('Column codigo'))
      await userEvent.click(tool('Painel de objetos'))
      await userEvent.click(tool('Painel de propriedades'))
      expect(screen.queryByRole('tree')).not.toBeInTheDocument()

      properties().querySelector('summary')!.focus()
      await userEvent.keyboard('{Escape}')
      expect(screen.queryByRole('region', { name: 'Propriedades' })).not.toBeInTheDocument()
      expect(tool('Painel de propriedades')).toHaveFocus()
      expect(onCanvas('Column codigo')).toHaveAttribute('aria-pressed', 'true')
    })

    it('opens small screens in Visualizar, and explains Layout there', async () => {
      windowWidth = 820
      renderPage()
      expect(screen.getByRole('radio', { name: 'Visualizar' })).toBeChecked()
      await userEvent.click(screen.getByRole('radio', { name: 'Layout' }))
      expect(screen.getByText(/A edição será feita no computador/)).toBeInTheDocument()
    })
  })
})
