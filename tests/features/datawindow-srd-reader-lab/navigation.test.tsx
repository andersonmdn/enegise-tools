import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { GUTTER, PAPER_MARGIN } from '@/features/datawindow-srd-reader-lab/components/zoom'
import { LAB_SRD, LAB_SRD_LINES, utf8 } from './fixtures'

/** ResizeObserver controlado pelo teste: jsdom não calcula layout. */
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = []
  target: Element | null = null
  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this)
  }
  observe(target: Element) {
    this.target = target
  }
  unobserve() {}
  disconnect() {
    this.target = null
  }
  fire(width: number) {
    this.callback([{ contentRect: { width } } as ResizeObserverEntry], this as unknown as ResizeObserver)
  }
}

/** Muda a largura disponível da visualização, como faz a janela ou um painel lateral. */
function resizeViewport(width: number) {
  const viewport = screen.getByTestId('layout-viewport')
  act(() => {
    for (const observer of FakeResizeObserver.instances) if (observer.target === viewport) observer.fire(width)
  })
}

const scrolled = vi.fn()

beforeEach(() => {
  FakeResizeObserver.instances = []
  vi.stubGlobal('ResizeObserver', FakeResizeObserver)
  scrolled.mockClear()
  Element.prototype.scrollIntoView = scrolled
})

afterEach(() => {
  vi.unstubAllGlobals()
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView
})

async function open(text: string, name = 'd_lab_ficticio.srd') {
  const user = userEvent.setup()
  render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf8(text)], name))
  await screen.findByRole('navigation', { name: 'Estrutura do DataWindow' })
  return user
}

const tree = () => within(screen.getByRole('navigation', { name: 'Estrutura do DataWindow' }))
const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const zoom = () => screen.getByLabelText('Zoom').textContent?.replace(/\s/g, '')
/** Largura do conteúdo de LAB_SRD: linha e retângulo vão até x=400. */
const LAB_WIDTH = 400
/** Faixa de bandas com régua vertical, à esquerda, e margem à direita da folha. */
const BORDER = GUTTER + PAPER_MARGIN

describe('Zoom e redimensionamento', () => {
  it('abre ajustado à largura e reajusta quando a área muda de tamanho', async () => {
    await open(LAB_SRD)
    resizeViewport(LAB_WIDTH / 2 + BORDER)
    expect(zoom()).toBe('50%')
    // Painel lateral fechado ou janela maior: mais espaço, até 100%.
    resizeViewport(LAB_WIDTH * 0.75 + BORDER)
    expect(zoom()).toBe('75%')
    resizeViewport(3000)
    expect(zoom()).toBe('100%')
    expect(screen.getByRole('button', { name: 'Ajustar à largura' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('preserva as proporções: posição e tamanho escalam juntos, o modelo não muda', async () => {
    await open(LAB_SRD)
    resizeViewport(LAB_WIDTH / 2 + BORDER)
    const text = canvas().getByRole('button', { name: 'Texto t_nome' })
    // text: x=10 y=8 width=120 height=16.
    expect(text).toHaveStyle({ left: '5px', top: '4px', width: '60px', height: '8px' })
  })

  it('zoom manual não salta com o redimensionamento; ajustar volta ao automático', async () => {
    const user = await open(LAB_SRD)
    resizeViewport(LAB_WIDTH / 2 + BORDER)
    await user.click(screen.getByRole('button', { name: 'Ampliar zoom' }))
    expect(zoom()).toBe('75%')
    expect(screen.getByText('manual')).toBeInTheDocument()
    resizeViewport(LAB_WIDTH / 4 + BORDER)
    expect(zoom()).toBe('75%')
    await user.click(screen.getByRole('button', { name: 'Reduzir zoom' }))
    expect(zoom()).toBe('50%')

    await user.click(screen.getByRole('button', { name: 'Ajustar à largura' }))
    expect(zoom()).toBe('25%')
    resizeViewport(LAB_WIDTH / 2 + BORDER)
    expect(zoom()).toBe('50%')
  })

  it('recolher e reabrir painéis laterais mantém a seleção; a nova largura é medida', async () => {
    const user = await open(LAB_SRD)
    resizeViewport(LAB_WIDTH / 2 + BORDER)
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    await user.click(screen.getByRole('button', { name: 'Detalhes' }))
    expect(screen.queryByRole('complementary', { name: 'Detalhes' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Estrutura' }))
    expect(screen.queryByRole('navigation', { name: 'Estrutura do DataWindow' })).toBeNull()
    // Sem os painéis, a área do desenho cresce e o ajuste automático acompanha.
    resizeViewport(LAB_WIDTH * 0.75 + BORDER)
    expect(zoom()).toBe('75%')

    await user.click(screen.getByRole('button', { name: 'Detalhes' }))
    await user.click(screen.getByRole('button', { name: 'Estrutura' }))
    expect(details().getByRole('heading', { name: 'Texto t_nome' })).toBeInTheDocument()
    expect(tree().getByRole('button', { name: 'Texto t_nome' })).toHaveAttribute('aria-current', 'true')
  })

  it('documento maior: várias bandas e muitos controles cabem na largura', async () => {
    // units=0: 8000 PBU de largura = 1750 px CSS a 100% (7/32 px por PBU na referência).
    const lines = ['release 22;', 'datawindow(units=0 )', 'header(height=160 )', 'detail(height=2400 )', 'summary(height=80 )', 'footer(height=80 )']
    for (let i = 0; i < 300; i++) {
      lines.push(`text(band=detail text="r${i}" x="${(i % 10) * 800}" y="${Math.floor(i / 10) * 80}" height="64" width="800" name=t_${i} )`)
    }
    await open(lines.join('\n'))
    resizeViewport(875 + BORDER)
    expect(zoom()).toBe('50%')
    expect(canvas().getAllByRole('button', { name: /^Texto t_/ })).toHaveLength(300)
    // x 7200 PBU = 1575 px; largura 800 PBU = 175 px; altura 64 PBU = 16 px; tudo a 50%.
    expect(canvas().getByRole('button', { name: 'Texto t_299' })).toHaveStyle({ left: '787.5px', width: '87.5px', height: '8px' })
  })
})

describe('Origem no SRD', () => {
  it('seleção no desenho mostra a instrução exata e a posição', async () => {
    const user = await open(LAB_SRD)
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    expect(details().getByText(/^linha 13, coluna 1 até a coluna/)).toBeInTheDocument()

    await user.click(details().getByRole('tab', { name: 'Origem no SRD' }))
    const region = details().getByRole('region', { name: 'Trecho do SRD' })
    const marked = [...region.querySelectorAll('[data-source-part]')].map((node) => node.textContent).join('')
    expect(marked).toBe(LAB_SRD_LINES[12])
    expect(details().getByText(/^Da linha 13, coluna 1 à linha 13, coluna/)).toBeInTheDocument()
  })

  it('a aba de origem acompanha a seleção feita na árvore e no desenho', async () => {
    const user = await open(LAB_SRD)
    await user.click(tree().getByRole('button', { name: /Texto t_dinamico/ }))
    await user.click(details().getByRole('tab', { name: 'Origem no SRD' }))
    expect(details().getByText(/^Da linha 19,/)).toBeInTheDocument()

    await user.click(canvas().getByRole('button', { name: 'Coluna SEGREDO_NOME' }))
    expect(details().getByRole('tab', { name: 'Origem no SRD' })).toHaveAttribute('aria-selected', 'true')
    expect(details().getByText(/^Da linha 14,/)).toBeInTheDocument()
  })

  it('"Ver na origem" destaca o atributo e diferencia o valor original do lido', async () => {
    const user = await open(LAB_SRD)
    await user.click(tree().getByRole('button', { name: /Texto t_dinamico/ }))
    const row = details().getByRole('rowheader', { name: 'x' }).closest('tr')!
    expect(row).toHaveTextContent('padrão0')
    expect(row).toHaveTextContent('expressãoif(1=1, 5, 10)')
    expect(row).toHaveTextContent('expressão (não avaliada)')
    await user.click(within(row).getByRole('button', { name: /Ver na origem/ }))

    const focus = details().getByRole('region', { name: 'Trecho do SRD' }).querySelector('[data-source-part="focus"]')
    expect(focus).toHaveTextContent('x="0~tif(1=1, 5, 10)"')
    expect(details().getByLabelText('Destacar atributo')).toHaveDisplayValue(/^x — linha 19/)
    expect(details().getByText('No arquivo').nextElementSibling).toHaveTextContent('"0~tif(1=1, 5, 10)"')
  })

  it('coluna de table(...) aponta para o seu column=(...) na linha certa', async () => {
    const user = await open(LAB_SRD)
    await user.click(tree().getByRole('button', { name: /Coluna da tabela codigo/ }))
    await user.click(details().getByRole('tab', { name: 'Origem no SRD' }))
    const region = details().getByRole('region', { name: 'Trecho do SRD' })
    expect(region.querySelector('[data-source-part="element"]')?.textContent).toMatch(/^column=\(type=long/)
  })

  it('instrução repetida: cada ocorrência mostra a própria linha', async () => {
    const same = 'text(band=detail text="igual" x="1" y="1" height="10" width="10" )'
    const user = await open(['detail(height=20 )', same, same].join('\n'))
    const [first, second] = canvas().getAllByRole('button', { name: 'Texto igual' })
    await user.click(second)
    expect(details().getByText(/^linha 3, coluna 1/)).toBeInTheDocument()
    await user.click(first)
    expect(details().getByText(/^linha 2, coluna 1/)).toBeInTheDocument()
  })

  it('instrução longa: mostra só uma janela e avisa o corte', async () => {
    const values = Array.from({ length: 6000 }, (_, i) => `"v${i}",`).join('')
    const user = await open(['detail(height=20 )', `data(${values})`].join('\n'))
    await user.click(tree().getByRole('button', { name: /^data/ }))
    await user.click(details().getByRole('tab', { name: 'Origem no SRD' }))
    expect(details().getByText(/parte da instrução depois deste trecho não é mostrada/)).toBeInTheDocument()
    expect(details().getByText(/^Instrução longa: mostrados 20\.000 de/)).toBeInTheDocument()
  })

  it('conteúdo com marcação é mostrado como texto, nunca como HTML', async () => {
    const user = await open(['detail(height=20 )', 'text(band=detail text="<img src=x onerror=alert(1)><b>negrito</b>" x="1" y="1" height="10" width="10" name=t_html )'].join('\n'))
    await user.click(tree().getByRole('button', { name: 'Texto t_html' }))
    await user.click(details().getByRole('tab', { name: 'Origem no SRD' }))
    expect(details().getByRole('region', { name: 'Trecho do SRD' })).toHaveTextContent('<img src=x onerror=alert(1)><b>negrito</b>')
    expect(document.querySelector('img')).toBeNull()
    expect(document.querySelector('b')).toBeNull()
  })
})

describe('Navegação por diagnósticos', () => {
  it('leva ao elemento: seleciona na árvore e no desenho, atualiza propriedades e rola até ele', async () => {
    const user = await open(LAB_SRD)
    await user.click(details().getByRole('tab', { name: /Diagnósticos/ }))
    const item = details().getByText(/report\(\.\.\.\) reconhecido pelo parser/).closest('li')!
    expect(item).toHaveTextContent('report r_sub')
    scrolled.mockClear()
    await user.click(within(item).getByRole('button', { name: 'Mostrar elemento' }))

    expect(details().getByRole('heading', { name: 'report r_sub' })).toBeInTheDocument()
    expect(tree().getByRole('button', { name: /report r_sub/ })).toHaveAttribute('aria-current', 'true')
    const drawn = canvas().getByRole('button', { name: 'report r_sub (não representado)' })
    expect(drawn).toHaveAttribute('aria-pressed', 'true')
    expect(scrolled.mock.contexts).toContain(drawn)
  })

  it('anterior e próximo percorrem os diagnósticos ligados a elementos', async () => {
    const user = await open(LAB_SRD)
    await user.click(details().getByRole('tab', { name: /Diagnósticos/ }))
    const item = details().getByText(/report\(\.\.\.\) reconhecido pelo parser/).closest('li')!
    await user.click(within(item).getByRole('button', { name: 'Mostrar elemento' }))

    const nav = () => within(details().getByRole('region', { name: 'Navegação por diagnóstico' }))
    const position = nav().getByText(/^Diagnóstico \d+ de \d+/).textContent
    await user.click(nav().getByRole('button', { name: /Próximo/ }))
    expect(nav().getByText(/^Diagnóstico \d+ de \d+/).textContent).not.toBe(position)
    const heading = details().getAllByRole('heading')[0].textContent
    expect(heading).not.toBe('report r_sub')
    await user.click(nav().getByRole('button', { name: /Anterior/ }))
    expect(details().getByRole('heading', { name: 'report r_sub' })).toBeInTheDocument()

    await user.click(nav().getByRole('button', { name: 'Lista de diagnósticos' }))
    expect(details().getByText(/report\(\.\.\.\) reconhecido pelo parser/).closest('li')).toHaveAttribute('aria-current', 'true')
  })

  it('diagnóstico geral explica que não tem elemento e não seleciona nada', async () => {
    const user = await open(LAB_SRD)
    await user.click(details().getByRole('tab', { name: /Diagnósticos/ }))
    const item = details().getByText(/^Cores, fontes e bordas/).closest('li')!
    expect(item).toHaveTextContent('observação geral, sem elemento associado')
    expect(within(item).queryByRole('button')).toBeNull()
  })

  it('elemento não desenhado: a visualização explica por quê', async () => {
    const user = await open(LAB_SRD)
    await user.click(tree().getByRole('button', { name: /Texto t_dinamico/ }))
    expect(canvas().getByRole('note')).toHaveTextContent('Texto t_dinamico não aparece no desenho: x definido por expressão.')
    await user.click(tree().getByRole('button', { name: /^htmltable/ }))
    expect(canvas().getByRole('note')).toHaveTextContent('htmltable: instrução sem representação no desenho.')
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    expect(canvas().queryByRole('note')).toBeNull()
  })

  it('a árvore marca instruções não interpretadas e elementos com aviso', async () => {
    await open(['detail(height=10 )', 'header(color="0" )', 'sparse(names="a" )'].join('\n'))
    expect(within(tree().getByRole('button', { name: /^sparse/ })).getByText('não interpretado')).toBeInTheDocument()
    expect(within(tree().getByRole('button', { name: /^Header/ })).getByText('com aviso')).toBeInTheDocument()
  })

  it('seleção preservada ao alternar abas e aviso quando o filtro a esconde', async () => {
    const user = await open(LAB_SRD)
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    await user.click(details().getByRole('tab', { name: 'Arquivo' }))
    await user.click(details().getByRole('tab', { name: 'Propriedades' }))
    expect(details().getByRole('heading', { name: 'Texto t_nome' })).toBeInTheDocument()

    await user.type(tree().getByLabelText('Filtrar elementos'), 'report')
    expect(tree().getByRole('note')).toHaveTextContent('O elemento selecionado não aparece com este filtro.')
    await user.click(tree().getByRole('button', { name: 'Limpar filtro' }))
    expect(tree().getByRole('button', { name: 'Texto t_nome' })).toHaveAttribute('aria-current', 'true')
  })

  it('aba Arquivo mostra o tempo das etapas e se as posições são exatas', async () => {
    const user = await open(LAB_SRD)
    await user.click(details().getByRole('tab', { name: 'Arquivo' }))
    expect(details().getByText('Tempo de cada etapa neste navegador')).toBeInTheDocument()
    expect(details().getByText(`exatas (${LAB_SRD_LINES.length} linhas)`)).toBeInTheDocument()
  })
})
