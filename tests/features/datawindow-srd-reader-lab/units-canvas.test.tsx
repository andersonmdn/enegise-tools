import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { utf8 } from './fixtures'

/**
 * Desenho de um SRD fictício em PowerBuilder units (units=0), com valores escolhidos para dar
 * números exatos na configuração de referência: 32 PBU = 7 px na horizontal, 4 PBU = 1 px na
 * vertical. O zoom fica em 100% (sem medida de largura no jsdom).
 */
const PBU_SRD_LINES = [
  'release 22;',
  'datawindow(units=0 timer_interval=0 color=16777215 processing=0 )',
  'header(height=128 color="536870912" )',
  'detail(height=100 color="536870912" )',
  'text(band=header alignment="0" text="Rotulo" border="0" color="0" x="32" y="16" height="64" width="320" font.face="Arial" font.height="-10" font.weight="700" font.italic="1" name=t_rotulo )',
  'text(band=detail alignment="0" text="Valor" border="0" color="0" x="64" y="12" height="76" width="640" font.height="-8" name=t_valor )',
  'text(band=detail alignment="0" text="Dinamico" border="0" color="0" x="704" y="12" height="76" width="320" font.height="-10~tIf(1=1,-10,-12)" name=t_expr )',
  'line(band=detail x1="0" y1="96" x2="3200" y2="96" pen.width="32" name=l_base )',
]
const PBU_SRD = PBU_SRD_LINES.join('\r\n')

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const px = (value: string) => Number.parseFloat(value)

let blobs: Blob[]

beforeEach(() => {
  blobs = []
  vi.stubGlobal('URL', Object.assign(Object.create(URL), {
    createObjectURL: (blob: Blob) => {
      blobs.push(blob)
      return 'blob:teste'
    },
    revokeObjectURL: vi.fn(),
  }))
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function open(text: string) {
  render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
  const user = userEvent.setup()
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf8(text)], 'd_unidades_ficticio.srd'))
  await screen.findByRole('navigation', { name: 'Estrutura do DataWindow' })
  return user
}

describe('Desenho com units=0 (PowerBuilder units)', () => {
  it('converte posição, tamanho e bandas por eixo, sem usar os valores como pixels', async () => {
    await open(PBU_SRD)
    const label = canvas().getByRole('button', { name: 'Texto t_rotulo' })
    // x 32 → 7 px; y 16 → 4 px; largura 320 → 70 px; altura 64 → 16 px.
    expect(label).toHaveStyle({ left: '7px', top: '4px', width: '70px', height: '16px' })
    expect(canvas().getByRole('button', { name: 'Texto t_valor' })).toHaveStyle({ width: '140px', height: '19px' })

    const bands = document.querySelectorAll<HTMLElement>('[data-band]')
    expect([...bands].map((band) => [band.dataset.band, band.style.top, band.style.height])).toEqual([
      ['header', '0px', '32px'],
      ['detail', '32px', '25px'],
    ])
    expect(screen.getByText('units=0 · PBU')).toBeInTheDocument()
  })

  it('font.height negativo vira pontos; expressão usa o tamanho de reserva identificado', async () => {
    const user = await open(PBU_SRD)
    await user.click(canvas().getByRole('button', { name: 'Texto t_expr' }))
    expect(details().getByRole('region', { name: 'Limitações deste elemento' })).toHaveTextContent(/expressão não avaliada.*10 pt, tamanho de reserva/)
    // Formas sem texto não recebem tamanho de fonte.
    expect(canvas().getByRole('button', { name: 'Linha l_base' })).not.toHaveAttribute('data-font-source')
    const inner = (name: string) => canvas().getByRole('button', { name }).firstElementChild as HTMLElement
    expect(px(inner('Texto t_rotulo').style.fontSize)).toBe(13) // 10 pt, pixel inteiro como o GDI
    expect(px(inner('Texto t_valor').style.fontSize)).toBe(11) // 8 pt
    expect(inner('Texto t_rotulo')).toHaveStyle({ fontWeight: '700', fontStyle: 'italic' })
    expect(canvas().getByRole('button', { name: 'Texto t_rotulo' })).toHaveAttribute('data-font-source', 'points')
    expect(canvas().getByRole('button', { name: 'Texto t_expr' })).toHaveAttribute('data-font-source', 'fallback')
  })

  it('a espessura do traço vem de pen.width convertido', async () => {
    await open(PBU_SRD)
    const line = document.querySelector('[data-band="detail"] line')!
    expect(px(line.getAttribute('stroke-width')!)).toBeCloseTo(7) // 32 PBU
    // A linha é desenhada na própria caixa (ordem do arquivo): coordenadas relativas à caixa.
    expect(line.getAttribute('x2')).toBe('700') // 3200 PBU
    // Posição na folha: topo do contêiner (que começa antes, pela folga da área de clique) +
    // deslocamento do desenho + coordenada da linha = 96 PBU = 24 px.
    const container = line.closest<HTMLElement>('[data-element-id]')!
    const svg = line.closest('svg')!
    expect(px(container.style.top) + px(svg.style.top) + Number(line.getAttribute('y1'))).toBeCloseTo(24)
    expect(px(container.style.left) + px(svg.style.left) + Number(line.getAttribute('x1'))).toBeCloseTo(0)
  })

  it('o painel mostra e grava o valor nativo, com a unidade', async () => {
    const user = await open(PBU_SRD)
    await user.click(canvas().getByRole('button', { name: 'Texto t_rotulo' }))
    expect(details().getByRole('textbox', { name: 'Altura' })).toHaveValue('64')
    expect(details().getByTestId('native-unit')).toHaveTextContent('PowerBuilder units (units=0)')

    const field = details().getByRole('textbox', { name: 'Altura' })
    await user.clear(field)
    await user.type(field, '80')
    await user.tab()
    expect(details().getByRole('textbox', { name: 'Altura' })).toHaveValue('80')
    expect(canvas().getByRole('button', { name: 'Texto t_rotulo' })).toHaveStyle({ height: '20px' })
  })

  it('o arraste remove o zoom, converte de volta e grava unidades nativas inteiras', async () => {
    const user = await open(PBU_SRD)
    const node = () => canvas().getByRole('button', { name: 'Texto t_rotulo' })
    // 70 px → 320 PBU na horizontal; 20 px → 80 PBU na vertical.
    fireEvent.pointerDown(node(), { button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(window, { clientX: 135, clientY: 110 })
    fireEvent.pointerMove(window, { clientX: 170, clientY: 120 })
    fireEvent.pointerUp(window, { clientX: 170, clientY: 120 })
    expect(details().getByRole('textbox', { name: 'X' })).toHaveValue('352')
    expect(details().getByRole('textbox', { name: 'Y' })).toHaveValue('96')
    expect(node()).toHaveStyle({ left: '77px', top: '24px' })

    // 1 px na horizontal não é múltiplo exato: 4,57 PBU, gravado como 5.
    const handle = node().querySelector('[data-handle="e"]')!
    fireEvent.pointerDown(handle, { button: 0, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(window, { clientX: 4, clientY: 0 })
    fireEvent.pointerMove(window, { clientX: 1, clientY: 0 })
    fireEvent.pointerUp(window, { clientX: 1, clientY: 0 })
    expect(details().getByRole('textbox', { name: 'Largura' })).toHaveValue('325')

    await user.click(screen.getByRole('button', { name: 'Exportar .srd' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Baixar arquivo' }))
    const exported = new TextDecoder().decode(await blobs.at(-1)!.arrayBuffer())
    // Só os atributos tocados mudam, e na unidade nativa; o resto do arquivo fica igual.
    expect(exported).toBe(PBU_SRD.replace('x="32" y="16" height="64" width="320"', 'x="352" y="96" height="64" width="325"'))
  })
})
