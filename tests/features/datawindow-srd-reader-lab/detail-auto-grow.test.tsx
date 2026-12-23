import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { LAYOUT_SRD, LAYOUT_SRD_LINES, utf16 } from './fixtures'

/**
 * Beta 0.1.0-beta.3: a banda Detail cresce com os controles. `LAYOUT_SRD` é fictício, em
 * `units=1` (a 100%, pixels = valores nativos; margem de 4 unidades). Bandas no desenho:
 * header 0–40, detail 40–160 (altura 120), summary e footer com altura 0. t_c: y=70, altura 20.
 */

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const control = (name: string) => canvas().getByRole('button', { name })
const paper = () => screen.getByTestId('design-paper')
const band = (id: string) => paper().querySelector<HTMLElement>(`[data-band="${id}"]`)!
const detailHeight = () => band('detail').style.height
const top = (name: string) => control(name).style.top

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

type User = ReturnType<typeof userEvent.setup>

async function open(text: string, user = userEvent.setup()) {
  render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf16(text, 'le')], 'd_layout_ficticio.srd'))
  await screen.findByRole('navigation', { name: 'Estrutura do DataWindow' })
  return user
}

async function exportAndReopen(user: User): Promise<string> {
  await user.click(screen.getByRole('button', { name: 'Exportar .srd' }))
  const dialog = within(await screen.findByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: 'Baixar arquivo' }))
  const bytes = new Uint8Array(await blobs.at(-1)!.arrayBuffer())
  const decoded = decodeSrdBytes(bytes)
  if (!decoded.ok) throw new Error('decodificação')
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([bytes], 'd_layout_ficticio_editado.srd'))
  await screen.findByRole('navigation', { name: 'Estrutura do DataWindow' })
  return decoded.text
}

async function setField(user: User, label: string, value: string) {
  const field = details().getByRole('textbox', { name: label })
  await user.clear(field)
  await user.type(field, `${value}{Enter}`)
}

const lineOf = (text: string, name: string) => text.split('\r\n').find((line) => line.includes(` name=${name} `))!
const detailLine = (text: string) => text.split('\r\n').find((line) => line.startsWith('detail('))

describe('Cenário A: crescimento durante o arraste', () => {
  it('o Detail cresce enquanto o Text é arrastado, grava ao soltar, exporta e reimporta', async () => {
    const user = await open(LAYOUT_SRD)
    expect(detailHeight()).toBe('120px')
    const node = control('Texto t_c')
    fireEvent.pointerDown(node, { button: 0, clientX: 60, clientY: 115 })
    fireEvent.pointerMove(window, { clientX: 60, clientY: 175 })
    // Durante o gesto: controle além da borda antiga, banda e folha já maiores, bandas seguintes descem.
    expect(top('Texto t_c')).toBe('130px')
    expect(detailHeight()).toBe('154px')
    expect(band('summary').style.top).toBe('194px')
    fireEvent.pointerMove(window, { clientX: 60, clientY: 215 })
    expect(detailHeight()).toBe('194px')
    fireEvent.pointerUp(window, { clientX: 60, clientY: 215 })
    expect(top('Texto t_c')).toBe('170px')
    expect(detailHeight()).toBe('194px')

    const text = await exportAndReopen(user)
    expect(detailLine(text)).toBe('detail(height=194 color="536870912" )')
    expect(lineOf(text, 't_c')).toContain('x="50" y="170" height="20" width="100"')
    // Só a linha do Detail e a do controle mudaram.
    expect(text.split('\r\n').filter((line, index) => line !== LAYOUT_SRD_LINES[index])).toHaveLength(2)
    expect(detailHeight()).toBe('194px')
    expect(top('Texto t_c')).toBe('170px')
  })

  it('Esc cancela o movimento e o crescimento temporário', async () => {
    await open(LAYOUT_SRD)
    fireEvent.pointerDown(control('Texto t_c'), { button: 0, clientX: 60, clientY: 115 })
    fireEvent.pointerMove(window, { clientX: 60, clientY: 215 })
    expect(detailHeight()).toBe('194px')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(detailHeight()).toBe('120px')
    expect(top('Texto t_c')).toBe('70px')
  })
})

describe('Cenário B: os demais controles continuam na conta', () => {
  it('a altura acomoda o elemento mais baixo de todos', async () => {
    const user = await open(LAYOUT_SRD)
    // r_caixa (y 10) fica com altura 200: base 210.
    await user.click(control('Retângulo r_caixa'))
    await setField(user, 'Altura', '200')
    expect(detailHeight()).toBe('214px')
    // Mover t_a para baixo, mas acima da base do retângulo: a banda não muda.
    fireEvent.pointerDown(control('Texto t_a'), { button: 0, clientX: 20, clientY: 50 })
    fireEvent.pointerMove(window, { clientX: 20, clientY: 150 })
    fireEvent.pointerUp(window, { clientX: 20, clientY: 150 })
    expect(top('Texto t_a')).toBe('104px')
    expect(detailHeight()).toBe('214px')
  })
})

describe('Cenário C: seleção múltipla', () => {
  it('a banda cresce pelo controle mais baixo do conjunto e as distâncias ficam', async () => {
    const user = await open(LAYOUT_SRD)
    await user.click(control('Texto t_a'))
    await user.keyboard('{Control>}')
    await user.click(control('Texto t_c'))
    await user.keyboard('{/Control}')
    fireEvent.pointerDown(control('Texto t_c'), { button: 0, clientX: 60, clientY: 115 })
    fireEvent.pointerMove(window, { clientX: 60, clientY: 195 })
    fireEvent.pointerUp(window, { clientX: 60, clientY: 195 })
    expect(top('Texto t_a')).toBe('84px')
    expect(top('Texto t_c')).toBe('150px')
    expect(detailHeight()).toBe('174px')
    expect(control('Texto t_a')).toHaveAttribute('aria-pressed', 'true')
    expect(control('Texto t_c')).toHaveAttribute('aria-pressed', 'true')

    const text = await exportAndReopen(user)
    expect(detailLine(text)).toBe('detail(height=174 color="536870912" )')
    expect(lineOf(text, 't_a')).toContain('x="10" y="84"')
    expect(lineOf(text, 't_c')).toContain('x="50" y="150"')
  })
})

describe('Cenário D: desfazer e refazer', () => {
  it('uma entrada só: posição e altura voltam e são reaplicadas juntas', async () => {
    const user = await open(LAYOUT_SRD)
    fireEvent.pointerDown(control('Texto t_c'), { button: 0, clientX: 60, clientY: 115 })
    fireEvent.pointerMove(window, { clientX: 60, clientY: 140 })
    fireEvent.pointerMove(window, { clientX: 60, clientY: 215 })
    fireEvent.pointerUp(window, { clientX: 60, clientY: 215 })
    expect(detailHeight()).toBe('194px')
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(top('Texto t_c')).toBe('70px')
    expect(detailHeight()).toBe('120px')
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    expect(top('Texto t_c')).toBe('170px')
    expect(detailHeight()).toBe('194px')
  })
})

describe('Cenário E: mover para cima', () => {
  it('a banda não diminui', async () => {
    await open(LAYOUT_SRD)
    fireEvent.pointerDown(control('Texto t_c'), { button: 0, clientX: 60, clientY: 115 })
    fireEvent.pointerMove(window, { clientX: 60, clientY: 215 })
    fireEvent.pointerUp(window, { clientX: 60, clientY: 215 })
    fireEvent.pointerDown(control('Texto t_c'), { button: 0, clientX: 60, clientY: 215 })
    fireEvent.pointerMove(window, { clientX: 60, clientY: 75 })
    fireEvent.pointerUp(window, { clientX: 60, clientY: 75 })
    expect(top('Texto t_c')).toBe('30px')
    expect(detailHeight()).toBe('194px')
  })
})

describe('Cenário F: teclado e painel de propriedades', () => {
  it('setas para baixo fazem a banda crescer, numa entrada do histórico', async () => {
    const user = await open(LAYOUT_SRD)
    await user.click(control('Texto t_c'))
    control('Texto t_c').focus()
    await user.keyboard('{Shift>}{ArrowDown>4/}{/Shift}')
    expect(top('Texto t_c')).toBe('110px')
    expect(detailHeight()).toBe('134px')
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(top('Texto t_c')).toBe('70px')
    expect(detailHeight()).toBe('120px')
  })

  it('Y e Altura pelo painel usam a mesma regra; a altura da banda editada à mão é respeitada', async () => {
    const user = await open(LAYOUT_SRD)
    await user.click(control('Texto t_c'))
    await setField(user, 'Y', '200')
    expect(detailHeight()).toBe('224px')
    await setField(user, 'Altura', '60')
    expect(detailHeight()).toBe('264px')
    // Reduzir a banda pelo painel não é desfeito pela regra.
    await user.click(canvas().getByRole('button', { name: /^Banda Detail/ }))
    await setField(user, 'Altura', '100')
    expect(detailHeight()).toBe('100px')
    const text = await exportAndReopen(user)
    expect(detailLine(text)).toBe('detail(height=100 color="536870912" )')
    expect(lineOf(text, 't_c')).toContain('y="200" height="60"')
  })

  it('arraste longo para baixo continua no Detail (decisão: ir para uma banda de baixo é por "Mudar de banda")', async () => {
    await open(LAYOUT_SRD)
    fireEvent.pointerDown(control('Texto t_c'), { button: 0, clientX: 60, clientY: 115 })
    fireEvent.pointerMove(window, { clientX: 60, clientY: 415 })
    fireEvent.pointerUp(window, { clientX: 60, clientY: 415 })
    expect(within(band('detail')).getByRole('button', { name: 'Texto t_c' })).toBeInTheDocument()
    expect(top('Texto t_c')).toBe('370px')
    expect(detailHeight()).toBe('394px')
  })

  it('"Mudar de banda" para o Detail mantém o Y e faz a banda crescer', async () => {
    const user = await open(LAYOUT_SRD)
    await user.click(control('Texto t_titulo'))
    await setField(user, 'Y', '150')
    // O cabeçalho não cresce sozinho.
    expect(band('header').style.height).toBe('40px')
    await user.selectOptions(details().getByRole('combobox', { name: 'Banda' }), 'detail')
    expect(within(band('detail')).getByRole('button', { name: 'Texto t_titulo' })).toBeInTheDocument()
    expect(top('Texto t_titulo')).toBe('150px')
    expect(detailHeight()).toBe('170px')
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(detailHeight()).toBe('120px')
  })

  it('altura por expressão: não é sobrescrita e o usuário é avisado', async () => {
    await open(LAYOUT_SRD.replace('detail(height=120 ', 'detail(height="120~tif( 1=1, 120, 80 )" '))
    fireEvent.pointerDown(control('Texto t_c'), { button: 0, clientX: 60, clientY: 115 })
    fireEvent.pointerMove(window, { clientX: 60, clientY: 215 })
    fireEvent.pointerUp(window, { clientX: 60, clientY: 215 })
    expect(top('Texto t_c')).toBe('170px')
    expect(await screen.findByText(/não é um número inteiro literal/)).toBeInTheDocument()
  })
})
