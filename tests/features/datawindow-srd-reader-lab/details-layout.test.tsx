import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { LAB_SRD, utf8 } from './fixtures'

/**
 * Lateral de detalhes reorganizada (modo Simples com "Mais", Avançado com acesso direto, Padrões
 * em janela) e laterais redimensionáveis pelos divisores (ponteiro e teclado). SRD fictício.
 */

class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver)
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function open(props: { initialMode?: 'view' | 'edit'; initialDetail?: 'simple' | 'advanced' } = {}) {
  const user = userEvent.setup()
  render(<SrdReaderLabPage initialMode={props.initialMode ?? 'edit'} initialDetail={props.initialDetail ?? 'simple'} />)
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf8(LAB_SRD)], 'd_lab_ficticio.srd'))
  await screen.findByRole('region', { name: 'Visualização do DataWindow' })
  return user
}

const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const tabNames = () => details().getAllByRole('tab').map((tab) => tab.textContent)

describe('Lateral de detalhes', () => {
  it('Simples: Propriedades em destaque; Alterações, Origem, Diagnósticos e Arquivo no "Mais", com contadores', async () => {
    const user = await open()
    expect(tabNames()).toEqual(['Propriedades'])
    expect(details().getByRole('tab', { name: 'Propriedades' })).toHaveAttribute('aria-selected', 'true')
    expect(details().getByRole('button', { name: 'Padrões' })).toHaveAttribute('aria-haspopup', 'dialog')
    const more = details().getByRole('button', { name: /^Mais/ })
    expect(more).toHaveAccessibleName(/Alterações \(0\).*Origem no SRD.*Diagnósticos \(\d+\).*Arquivo/)

    await user.click(more)
    const menu = within(await screen.findByRole('menu'))
    expect(menu.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Alterações0',
      'Origem no SRD',
      expect.stringMatching(/^Diagnósticos\d+$/),
      'Arquivo',
    ])
    await user.click(menu.getByRole('menuitem', { name: /Alterações/ }))
    // A aba escolhida aparece na barra enquanto estiver aberta, com o contador.
    expect(details().getByRole('tab', { name: 'Alterações (0)' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: 'Alterações (0)' })).toBeInTheDocument()
    await user.click(details().getByRole('tab', { name: 'Propriedades' }))
    expect(tabNames()).toEqual(['Propriedades'])
  })

  it('Avançado: todas as abas técnicas direto, sem "Mais"; o seletor fica no topo em todas as abas', async () => {
    const user = await open({ initialDetail: 'advanced' })
    expect(tabNames()).toEqual(['Propriedades', 'Alterações (0)', 'Origem no SRD', expect.stringMatching(/^Diagnósticos \(\d+\)$/), 'Arquivo'])
    expect(details().queryByRole('button', { name: /^Mais/ })).toBeNull()
    await user.click(details().getByRole('tab', { name: 'Arquivo' }))
    // Voltar ao Simples numa aba técnica: ela continua aberta, agora vinda do "Mais".
    await user.click(details().getByRole('button', { name: 'Simples' }))
    expect(tabNames()).toEqual(['Propriedades', 'Arquivo'])
    expect(details().getByRole('tab', { name: 'Arquivo' })).toHaveAttribute('aria-selected', 'true')
  })

  it('Visualizar (Simples): Origem e Diagnósticos no "Mais"; sem Padrões', async () => {
    await open({ initialMode: 'view' })
    expect(tabNames()).toEqual(['Propriedades', 'Documento'])
    expect(details().getByRole('button', { name: /^Mais/ })).toHaveAccessibleName(/Origem no SRD.*Diagnósticos/)
    expect(details().queryByRole('button', { name: 'Padrões' })).toBeNull()
  })

  it('Padrões abre a janela ampla e Esc volta ao editor com a seleção preservada', async () => {
    const user = await open()
    const canvas = within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
    const control = canvas.getAllByRole('button', { pressed: false })[0]
    await user.click(control)
    await user.click(details().getByRole('button', { name: 'Padrões' }))
    expect(await screen.findByRole('dialog', { name: 'Padrões de DataWindow' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Padrões de DataWindow' })).toBeNull()
    expect(control).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Laterais redimensionáveis', () => {
  const separator = (name: string) => screen.getByRole('separator', { name })
  const width = (name: string) => screen.getByRole('complementary', { name }).style.width

  it('teclado: setas ajustam, Shift acelera, Home e End vão aos limites; uma lateral não muda a outra', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1400)
    const user = await open()
    const left = separator('Largura da estrutura')
    const right = separator('Largura dos detalhes')
    expect(left).toHaveAttribute('aria-orientation', 'vertical')
    expect(left).toHaveAttribute('aria-controls', 'editor-structure-panel')
    expect(left).toHaveAttribute('aria-valuenow', '256')
    expect(left).toHaveAttribute('aria-valuemin', '190')
    expect(right).toHaveAttribute('aria-valuenow', '320')
    expect(right).toHaveAttribute('aria-valuemin', '270')

    left.focus()
    await user.keyboard('{ArrowRight}')
    expect(width('Estrutura')).toBe('272px')
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    expect(width('Estrutura')).toBe('208px')
    await user.keyboard('{Home}')
    expect(width('Estrutura')).toBe('190px')
    expect(width('Detalhes')).toBe('320px')

    // À direita, a seta para a esquerda alarga o painel.
    right.focus()
    await user.keyboard('{ArrowLeft}')
    expect(width('Detalhes')).toBe('336px')
    await user.keyboard('{End}')
    // Máximo: 45% de 1400 px, dentro do espaço com o desenho em 480 px e a estrutura em 190 px.
    expect(right).toHaveAttribute('aria-valuemax', '630')
    expect(width('Detalhes')).toBe('630px')
    expect(width('Estrutura')).toBe('190px')
  })

  it('ponteiro: arrastar além do divisor continua o ajuste e respeita os limites; soltar encerra', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1400)
    await open()
    const left = separator('Largura da estrutura')
    fireEvent.pointerDown(left, { button: 0, clientX: 256, pointerId: 1 })
    expect(document.body).toHaveClass('select-none')
    fireEvent.pointerMove(left, { clientX: 300, pointerId: 1 })
    expect(width('Estrutura')).toBe('300px')
    fireEvent.pointerMove(left, { clientX: 5000, pointerId: 1 })
    expect(width('Estrutura')).toBe(`${Number(left.getAttribute('aria-valuemax'))}px`)
    fireEvent.pointerMove(left, { clientX: -5000, pointerId: 1 })
    expect(width('Estrutura')).toBe('190px')
    fireEvent.pointerUp(left, { clientX: -5000, pointerId: 1 })
    expect(document.body).not.toHaveClass('select-none')
    fireEvent.pointerMove(left, { clientX: 400, pointerId: 1 })
    expect(width('Estrutura')).toBe('190px')
  })

  it('as larguras valem para o próximo arquivo aberto na mesma sessão', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1400)
    const user = await open()
    separator('Largura dos detalhes').focus()
    await user.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    expect(width('Detalhes')).toBe('384px')
    await act(async () => {
      await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf8(LAB_SRD)], 'outro_ficticio.srd'))
    })
    await screen.findByRole('region', { name: 'Visualização do DataWindow' })
    expect(width('Detalhes')).toBe('384px')
  })

  it('cancelar o ponteiro ou desmontar o divisor no meio do arraste devolve a seleção de texto', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1400)
    const user = await open()
    const left = separator('Largura da estrutura')
    fireEvent.pointerDown(left, { button: 0, clientX: 256, pointerId: 1 })
    // Um segundo ponteiro não troca a origem do arraste.
    fireEvent.pointerDown(left, { button: 0, clientX: 10, pointerId: 2 })
    fireEvent.pointerMove(left, { clientX: 266, pointerId: 1 })
    expect(width('Estrutura')).toBe('266px')
    fireEvent.pointerCancel(left, { pointerId: 1 })
    expect(document.body).not.toHaveClass('select-none')

    fireEvent.pointerDown(separator('Largura da estrutura'), { button: 0, clientX: 266, pointerId: 3 })
    expect(document.body).toHaveClass('select-none')
    // Fecha a estrutura pela barra: o divisor some no meio do arraste.
    await user.click(screen.getByRole('button', { name: 'Estrutura', exact: true }))
    expect(screen.queryByRole('separator', { name: 'Largura da estrutura' })).toBeNull()
    expect(document.body).not.toHaveClass('select-none')
  })

  it('as setas no divisor não movem o controle selecionado no desenho', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1400)
    const user = await open()
    const canvas = within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
    await user.click(canvas.getAllByRole('button', { pressed: false })[0])
    separator('Largura dos detalhes').focus()
    await user.keyboard('{ArrowLeft}{ArrowUp}{ArrowRight}')
    expect(details().getByRole('button', { name: /^Mais/ })).toHaveAccessibleName(/Alterações \(0\)/)
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
  })

  it('mouse movido sem botão pressionado encerra um arraste que perdeu o soltar', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1400)
    await open()
    const left = separator('Largura da estrutura')
    fireEvent.pointerDown(left, { button: 0, buttons: 1, clientX: 256, pointerId: 7, pointerType: 'mouse' })
    fireEvent.pointerMove(left, { buttons: 1, clientX: 280, pointerId: 7, pointerType: 'mouse' })
    expect(width('Estrutura')).toBe('280px')
    fireEvent.pointerMove(left, { buttons: 0, clientX: 400, pointerId: 7, pointerType: 'mouse' })
    expect(width('Estrutura')).toBe('280px')
    expect(document.body).not.toHaveClass('select-none')
  })
})
