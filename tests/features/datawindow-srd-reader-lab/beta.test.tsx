import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { CALIBRATION_SOURCE, kitText } from '../srd-validation-kit/sources'
import { LAB_SRD, utf16 } from './fixtures'

/**
 * Projeto Beta: visualização somente leitura como caminho principal, cores e fontes pelas camadas
 * centrais, apresentação, imagem, impressão e ajuda. Os documentos são sintéticos: o fixture do
 * laboratório e o pacote de calibração do kit.
 */

const CALIBRATION = kitText(CALIBRATION_SOURCE)

async function open(text: string, name = 'd_beta_ficticio.srd') {
  const user = userEvent.setup()
  render(<SrdReaderLabPage />)
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf16(text, 'le')], name))
  await screen.findByRole('region', { name: 'Visualização do DataWindow' })
  return user
}

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const box = (name: string) => document.querySelector<HTMLElement>(`[aria-label$="${name}"] > span:not([data-border-frame])`)!

describe('modo Visualizar (padrão do Beta)', () => {
  it('abre só para leitura, com o desenho em destaque e sem ferramentas de edição', async () => {
    await open(LAB_SRD)
    expect(screen.getByRole('button', { name: 'Visualizar' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Editar (experimental)' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('toolbar', { name: 'Layout e controles' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Exportar .srd' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull()
    // Estrutura recolhida; detalhes abertos com a consulta simplificada.
    expect(screen.queryByRole('navigation', { name: 'Estrutura do DataWindow' })).toBeNull()
    expect(details().getByRole('tab', { name: 'Propriedades' })).toHaveAttribute('aria-selected', 'true')
    expect(details().getByTestId('document-overview')).toBeInTheDocument()
    expect(details().getByTestId('coverage-table')).toHaveTextContent('Relatório aninhado')
  })

  it('seleciona e mostra propriedades em linguagem comum, sem alças nem movimento', async () => {
    const user = await open(LAB_SRD)
    const text = canvas().getByRole('button', { name: 'Texto t_nome' })
    const before = text.style.left
    await user.click(text)
    expect(screen.queryAllByTestId('selection-handle')).toHaveLength(0)
    const inspector = within(details().getByTestId('inspector'))
    expect(inspector.getByText('Tipo')).toBeInTheDocument()
    expect(inspector.getByText('Posição')).toBeInTheDocument()
    expect(inspector.getByText('Cor do texto')).toBeInTheDocument()
    // Setas navegam; não movem.
    fireEvent.keyDown(text, { key: 'ArrowRight' })
    expect(canvas().getByRole('button', { name: 'Texto t_nome' }).style.left).toBe(before)
    fireEvent.pointerDown(text, { button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(globalThis as unknown as Window, { clientX: 80, clientY: 40 })
    fireEvent.pointerUp(globalThis as unknown as Window, { clientX: 80, clientY: 40 })
    expect(canvas().getByRole('button', { name: 'Texto t_nome' }).style.left).toBe(before)
  })

  it('avisa sobre representação parcial e leva ao resumo do documento', async () => {
    const user = await open(LAB_SRD)
    const note = screen.getByTestId('coverage-note')
    expect(note).toHaveTextContent(/relatório aninhado \(não representado\)/)
    await user.click(within(note).getByRole('button', { name: 'Ver detalhes' }))
    expect(details().getByRole('tab', { name: 'Documento' })).toHaveAttribute('aria-selected', 'true')
  })

  it('o modo Editar (experimental) traz de volta as ferramentas e a exportação', async () => {
    const user = await open(LAB_SRD)
    await user.click(screen.getByRole('button', { name: 'Editar (experimental)' }))
    expect(screen.getByRole('button', { name: 'Exportar .srd' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeInTheDocument()
    expect(screen.getByRole('toolbar', { name: 'Layout e controles' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Visualizar' }))
    expect(screen.queryByRole('button', { name: 'Exportar .srd' })).toBeNull()
  })
})

describe('modo Visualizar: nenhum atalho altera o documento', () => {
  it('Delete, Ctrl+Z, Ctrl+Y, Ctrl+D e setas não mudam nada, no desenho e na estrutura', async () => {
    const user = await open(LAB_SRD)
    const before = canvas().getAllByRole('button').length
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    for (const keys of ['{Delete}', '{Backspace}', '{Control>}z{/Control}', '{Control>}y{/Control}', '{Control>}d{/Control}', '{Shift>}{ArrowRight}{/Shift}']) await user.keyboard(keys)
    expect(canvas().getAllByRole('button')).toHaveLength(before)
    expect(canvas().getByRole('button', { name: 'Texto t_nome' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Estrutura' }))
    const tree = within(screen.getByRole('navigation', { name: 'Estrutura do DataWindow' }))
    await user.click(tree.getByRole('button', { name: 'Texto t_nome' }))
    for (const keys of ['{Delete}', '{Control>}z{/Control}', '{Control>}d{/Control}']) await user.keyboard(keys)
    expect(canvas().getAllByRole('button')).toHaveLength(before)
    expect(screen.getByText('sem alterações')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Exportar .srd' })).toBeNull()
  })

  it('a aba Campos (inserir no layout) só existe no modo Editar, e a ferramenta não passa de um modo ao outro', async () => {
    const user = await open(LAB_SRD)
    await user.click(screen.getByRole('button', { name: 'Estrutura' }))
    expect(screen.queryByRole('tab', { name: /Campos/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Editar (experimental)' }))
    await user.click(screen.getByRole('tab', { name: /Campos/ }))
    expect(screen.getByRole('tab', { name: /Campos/ })).toHaveAttribute('aria-selected', 'true')
    await user.click(screen.getByRole('button', { name: 'Visualizar' }))
    expect(screen.queryByRole('tab', { name: /Campos/ })).toBeNull()
    expect(screen.getByRole('navigation', { name: 'Estrutura do DataWindow' })).toBeInTheDocument()
  })
})

describe('cores e fontes do pacote de calibração (sintético)', () => {
  it('RGB documentado, cores do sistema, transparência, modos de fundo e expressão', async () => {
    await open(CALIBRATION, 'val08_01_cores_fontes.srd')
    const fill = (name: string) => document.querySelector<HTMLElement>(`[aria-label="Retângulo r_${name}"] [data-shape]`)!.style.background
    expect(fill('vermelho')).toBe('rgb(255, 0, 0)')
    expect(fill('laranja')).toBe('rgb(255, 128, 0)')
    expect(fill('roxo')).toBe('rgb(128, 0, 128)')
    expect(fill('sis_fundo_janela')).toBe('rgb(255, 255, 255)')
    expect(fill('sis_face_botao')).toBe('rgb(240, 240, 240)')
    expect(fill('sis_area_trabalho')).toBe('rgb(171, 171, 171)')

    // Banda com cor própria; banda transparente não pinta.
    expect(document.querySelector<HTMLElement>('[data-band="header"]')!.style.background).toBe('rgb(166, 202, 240)')
    expect(document.querySelector<HTMLElement>('[data-band="detail"]')!.style.background).toBe('')

    // Modo 1: transparente (a cor é ignorada); modo 0 e 2: opaco; cor transparente: nada.
    expect(box('t_modo1').style.background).toBe('')
    expect(box('t_modo0').style.background).toBe('rgb(255, 255, 0)')
    expect(box('t_modo2').style.background).toBe('rgb(255, 255, 0)')
    expect(box('t_transparente').style.background).toBe('')

    // Cor por expressão: o padrão declarado (255 = vermelho), nunca o resultado.
    expect(box('t_expressao').style.color).toBe('rgb(255, 0, 0)')
    expect(box('t_texto_sistema').style.background).toBe('rgb(240, 240, 240)')
  })

  it('fontes, alinhamento e bordas vêm da camada de tipografia, com o nome original preservado', async () => {
    const user = await open(CALIBRATION, 'val08_01_cores_fontes.srd')
    expect(box('t_mssans8').style.fontFamily.replace(/"/g, '')).toMatch(/^MS Sans Serif, Microsoft Sans Serif, Tahoma/)
    expect(box('t_courier10').style.textDecorationLine).toBe('line-through')
    expect(box('t_direita').style.justifyContent).toBe('flex-end')
    expect(box('t_centro').style.justifyContent).toBe('center')
    expect(box('t_arial10b').style.fontWeight).toBe('700')
    await user.click(canvas().getByRole('button', { name: 'Texto t_expressao' }))
    expect(within(details().getByTestId('inspector')).getByText(/Propriedades dinâmicas/)).toHaveTextContent('color')
  })
})

describe('apresentação, imagem, impressão e ajuda', () => {
  const fetchSpy = vi.fn()
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchSpy)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    fetchSpy.mockReset()
  })

  it('apresenta só o desenho, sem seleção, sem controles invisíveis, e sai com Esc', async () => {
    const user = await open(LAB_SRD)
    await user.click(screen.getByRole('button', { name: 'Apresentar' }))
    const dialog = screen.getByRole('dialog', { name: 'Modo apresentação' })
    const paper = within(dialog).getByTestId('design-paper')
    expect(paper.dataset.variant).toBe('present')
    expect(within(paper).queryAllByRole('button')).toHaveLength(0)
    expect(paper.querySelector('[data-hidden-runtime]')).toBeNull()
    expect(within(dialog).getByRole('button', { name: 'Largura' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(dialog).getByRole('button', { name: 'Inteiro' }))
    expect(within(dialog).getByRole('button', { name: 'Inteiro' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(dialog).getByRole('button', { name: 'Largura' })).toHaveAttribute('aria-pressed', 'false')
    // O foco fica dentro da apresentação (diálogo modal).
    for (let index = 0; index < 12; index += 1) {
      await user.tab()
      expect(dialog.contains(document.activeElement)).toBe(true)
    }
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Modo apresentação' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Apresentar' })).toHaveFocus()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('oferece a imagem PNG do documento inteiro, com nome seguro', async () => {
    const user = await open(LAB_SRD, 'd_pedido ficticio.srd')
    await user.click(screen.getByRole('button', { name: 'Imagem PNG' }))
    const dialog = screen.getByRole('dialog', { name: 'Exportar imagem' })
    expect(within(dialog).getByText('Arquivo: d_pedido_ficticio_visualizacao.png')).toBeInTheDocument()
    expect(within(dialog).getByRole('radio', { name: 'Tamanho real (100%)' })).toBeChecked()
    expect(within(dialog).getByRole('button', { name: 'Gerar PNG' })).toBeEnabled()
  })

  it('falha na geração da imagem: mensagem simples, sem detalhes técnicos, e pode tentar de novo', async () => {
    class FailingImage {
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onerror?.())
      }
    }
    vi.stubGlobal('Image', FailingImage)
    const user = await open(LAB_SRD)
    await user.click(screen.getByRole('button', { name: 'Imagem PNG' }))
    const dialog = screen.getByRole('dialog', { name: 'Exportar imagem' })
    await user.click(within(dialog).getByRole('button', { name: 'Gerar PNG' }))
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Não foi possível gerar a imagem: o navegador não conseguiu montar a imagem do desenho.')
    expect(within(dialog).getByRole('button', { name: 'Gerar PNG' })).toBeEnabled()
    expect(within(dialog).getByRole('radio', { name: 'Tamanho real (100%)' })).toBeEnabled()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('imprime pelo navegador uma folha sem ferramentas e a retira depois', async () => {
    const print = vi.fn()
    vi.stubGlobal('print', print)
    const user = await open(LAB_SRD)
    await user.click(screen.getByRole('button', { name: 'Imprimir' }))
    const stage = screen.getByTestId('print-stage')
    expect(stage.parentElement).toBe(document.body)
    expect(within(stage).getByTestId('design-paper').dataset.variant).toBe('export')
    await waitFor(() => expect(print).toHaveBeenCalledTimes(1))
    fireEvent(globalThis as unknown as Window, new Event('afterprint'))
    await waitFor(() => expect(screen.queryByTestId('print-stage')).toBeNull())
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('a folha de impressão sai da página também sem o aviso de fim e ao fechar o documento', async () => {
    vi.stubGlobal('print', vi.fn())
    const user = await open(LAB_SRD)
    await user.click(screen.getByRole('button', { name: 'Imprimir' }))
    expect(screen.getByTestId('print-stage')).toBeInTheDocument()
    // Sem `afterprint`: a reserva retira a folha.
    await waitFor(() => expect(screen.queryByTestId('print-stage')).toBeNull(), { timeout: 3000 })
    // Imprimir de novo funciona.
    await user.click(screen.getByRole('button', { name: 'Imprimir' }))
    expect(screen.getByTestId('print-stage')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(screen.queryByTestId('print-stage')).toBeNull()
  })

  it('a ajuda traz o guia rápido, as limitações e a privacidade', async () => {
    const user = userEvent.setup()
    render(<SrdReaderLabPage />)
    await user.click(screen.getByRole('button', { name: 'Ajuda' }))
    const dialog = screen.getByRole('dialog', { name: 'Ajuda do DataWindow Editor' })
    expect(within(dialog).getByRole('heading', { name: 'Limitações conhecidas' })).toBeInTheDocument()
    expect(within(dialog).getByRole('heading', { name: 'Reportar um problema' })).toBeInTheDocument()
    expect(within(dialog).getByText(/Nunca anexe arquivos \.srd/)).toBeInTheDocument()
  })
})
