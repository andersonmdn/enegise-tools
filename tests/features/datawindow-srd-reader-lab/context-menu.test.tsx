import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { GROUPBOX_SRD, LAYOUT_SRD, utf16 } from './fixtures'

/**
 * Beta 0.1.0-beta.4: menus contextuais, cenários A a H do pedido, só com SRDs fictícios.
 * `LAYOUT_SRD` e `GROUPBOX_SRD` estão em `units=1`; no jsdom a folha fica em (0, 0) com zoom 1:
 * coordenadas de tela = valores nativos. LAYOUT: header 0–40, detail 40–160. GROUPBOX: header
 * 0–30, detail 30–180.
 */

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const tree = () => within(screen.getByRole('navigation', { name: 'Estrutura do DataWindow' }))
const control = (name: string) => canvas().getByRole('button', { name })
const selected = (name: string) => control(name).getAttribute('aria-pressed') === 'true'
const paper = () => screen.getByTestId('design-paper')
const viewport = () => screen.getByTestId('layout-viewport')
const menu = () => screen.getByRole('menu')
const item = (name: RegExp) => within(menu()).getByRole('menuitem', { name })
const itemNames = () => within(menu()).queryAllByRole('menuitem').map((node) => node.textContent ?? '')
const texts = () => canvas().getAllByRole('button', { name: /^Texto / })

/** Botão direito no ponto dado, disparado no elemento de cima, como o navegador faria. */
function rightClick(element: Element, x: number, y: number) {
  return fireEvent.contextMenu(element, { button: 2, clientX: x, clientY: y })
}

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
  // O posicionamento do menu (Radix) observa o tamanho; o jsdom não tem ResizeObserver.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

type User = ReturnType<typeof userEvent.setup>

async function open(text: string, options: { mode?: 'view' | 'edit'; detail?: 'simple' | 'advanced' } = {}, user = userEvent.setup()) {
  render(<SrdReaderLabPage initialMode={options.mode ?? 'edit'} initialDetail={options.detail ?? 'simple'} />)
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf16(text, 'le')], 'd_ficticio.srd'))
  await screen.findByRole('region', { name: 'Visualização do DataWindow' })
  return user
}

async function exportAndReopen(user: User): Promise<string> {
  await user.click(screen.getByRole('button', { name: 'Exportar .srd' }))
  const dialog = within(await screen.findByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: 'Baixar arquivo' }))
  const bytes = new Uint8Array(await blobs.at(-1)!.arrayBuffer())
  const decoded = decodeSrdBytes(bytes)
  if (!decoded.ok) throw new Error('decodificação')
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([bytes], 'd_ficticio_editado.srd'))
  await screen.findByRole('region', { name: 'Visualização do DataWindow' })
  return decoded.text
}

/** Abre o submenu pelo teclado e devolve seus itens. */
async function submenu(user: User, name: RegExp) {
  const trigger = item(name)
  act(() => trigger.focus())
  await user.keyboard('{ArrowRight}')
  const menus = await screen.findAllByRole('menu')
  return within(menus.at(-1)!)
}

const lines = (text: string, fragment: string) => text.split('\r\n').filter((line) => line.includes(fragment))

describe('Cenário A: elemento individual (Text)', () => {
  it('propriedades, duplicar, excluir, exportar e reimportar pelo menu', async () => {
    const user = await open(LAYOUT_SRD)
    expect(rightClick(control('Texto t_a'), 20, 50)).toBe(false)
    expect(selected('Texto t_a')).toBe(true)
    expect(menu()).toHaveAccessibleName('Texto t_a')
    expect(itemNames().map((name) => name.replace(/Ctrl\+D|Delete/, ''))).toEqual(['Editar propriedades', 'Duplicar', 'Mover para banda', 'Excluir'])
    // Uma só seleção: alinhar não se aplica e não aparece.
    expect(within(menu()).queryByRole('menuitem', { name: /Alinhar/ })).toBeNull()

    await user.click(item(/^Editar propriedades/))
    expect(screen.queryByRole('menu')).toBeNull()
    const panel = screen.getByRole('tabpanel', { name: 'Propriedades' })
    await waitFor(() => expect(panel).toHaveFocus())
    // O modo Simples escolhido continua.
    expect(details().getByRole('button', { name: 'Simples' })).toHaveAttribute('aria-pressed', 'true')

    rightClick(control('Texto t_a'), 20, 50)
    await user.click(item(/^Duplicar/))
    expect(texts()).toHaveLength(5)
    expect(selected('Texto t_a')).toBe(false)
    const copy = texts().find((node) => node.getAttribute('aria-pressed') === 'true')!
    await waitFor(() => expect(copy).toHaveFocus())

    rightClick(copy, 25, 55)
    await user.click(item(/^Excluir/))
    expect(texts()).toHaveLength(4)

    // Ctrl+Z desfaz a exclusão: a cópia volta, uma entrada por ação.
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true })
    expect(texts()).toHaveLength(5)
    const text = await exportAndReopen(user)
    expect(lines(text, 'text="Primeiro"')).toHaveLength(2)
    expect(texts()).toHaveLength(5)
  })
})

describe('Cenário B: Column', () => {
  it('propriedades mostram o campo; duplicar e mover para outra banda; exporta e reimporta', async () => {
    const user = await open(LAYOUT_SRD)
    rightClick(control('Coluna campo_a'), 210, 50)
    await user.click(item(/^Editar propriedades/))
    expect(details().getAllByText('campo_a').length).toBeGreaterThan(0)

    rightClick(control('Coluna campo_a'), 210, 50)
    await user.click(item(/^Duplicar/))
    const copies = canvas().getAllByRole('button', { name: /^Coluna / })
    expect(copies).toHaveLength(2)
    const copy = copies.find((node) => node.getAttribute('aria-pressed') === 'true')!

    rightClick(copy, 215, 55)
    const bands = await submenu(user, /^Mover para banda/)
    // A banda atual não é oferecida.
    expect(bands.getAllByRole('menuitem').map((node) => node.textContent)).toEqual(['Header', 'Summary', 'Footer'])
    await user.click(bands.getByRole('menuitem', { name: 'Header' }))
    expect(screen.queryByRole('menu')).toBeNull()

    const text = await exportAndReopen(user)
    const columns = lines(text, 'column(band=')
    expect(columns).toHaveLength(2)
    expect(columns.filter((line) => line.startsWith('column(band=header id=1 '))).toHaveLength(1)
    expect(columns.filter((line) => line.startsWith('column(band=detail id=1 '))).toHaveLength(1)
  })
})

describe('Cenário C: seleção múltipla', () => {
  it('botão direito num selecionado preserva o conjunto; alinhar desfaz e refaz', async () => {
    const user = await open(LAYOUT_SRD)
    await user.click(tree().getByRole('button', { name: 'Texto t_a' }))
    fireEvent.click(tree().getByRole('button', { name: 'Texto t_b' }), { ctrlKey: true })
    expect(selected('Texto t_a') && selected('Texto t_b')).toBe(true)

    rightClick(control('Texto t_a'), 20, 50)
    expect(selected('Texto t_a') && selected('Texto t_b')).toBe(true)
    expect(menu()).toHaveAccessibleName('2 elementos selecionados')
    expect(item(/^Editar propriedades em lote/)).toBeInTheDocument()
    expect(item(/^Duplicar seleção/)).toBeInTheDocument()
    expect(item(/^Excluir seleção/)).toBeInTheDocument()
    // Distribuir exige três controles: aparece desabilitado, com o motivo.
    const spacing = await submenu(user, /^Distribuir e igualar/)
    const distribute = spacing.getByRole('menuitem', { name: /Distribuir horizontalmente/ })
    expect(distribute).toHaveAttribute('aria-disabled', 'true')
    expect(distribute).toHaveTextContent(/Indisponível:/)
    // Continua alcançável pelas setas (o motivo é lido), mas Enter não executa nem fecha.
    await waitFor(() => expect(distribute).toHaveFocus())
    await user.keyboard('{Enter}')
    expect(distribute).toBeInTheDocument()
    expect(control('Texto t_a').style.left).toBe('10px')
    await user.keyboard('{ArrowLeft}')

    const align = await submenu(user, /^Alinhar/)
    await user.click(align.getByRole('menuitem', { name: 'Alinhar à esquerda' }))
    // Referência: t_b (último acrescentado), x = 30.
    expect(control('Texto t_a').style.left).toBe('30px')
    expect(selected('Texto t_a') && selected('Texto t_b')).toBe(true)

    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true })
    expect(control('Texto t_a').style.left).toBe('10px')
    fireEvent.keyDown(viewport(), { key: 'y', ctrlKey: true })
    expect(control('Texto t_a').style.left).toBe('30px')
  })

  it('botão direito fora da seleção passa a selecionar só o elemento clicado', async () => {
    await open(LAYOUT_SRD)
    fireEvent.click(tree().getByRole('button', { name: 'Texto t_a' }))
    fireEvent.click(tree().getByRole('button', { name: 'Texto t_b' }), { ctrlKey: true })
    rightClick(control('Texto t_c'), 60, 115)
    expect(selected('Texto t_c')).toBe(true)
    expect(selected('Texto t_a') || selected('Texto t_b')).toBe(false)
    expect(menu()).toHaveAccessibleName('Texto t_c')
  })
})

describe('Cenário D: GroupBox', () => {
  it('interior abre o menu do controle de dentro; borda e título, o do GroupBox; interior vazio cria ali', async () => {
    const user = await open(GROUPBOX_SRD)
    const group = control('Group box gb_dados')
    // Column em 20–100 × 30–46 da banda detail (y de tela = 30 + y).
    rightClick(group, 60, 68)
    expect(menu()).toHaveAccessibleName('Coluna campo_codigo')
    expect(selected('Coluna campo_codigo')).toBe(true)
    await user.keyboard('{Escape}')

    rightClick(group, 12, 100)
    expect(menu()).toHaveAccessibleName('Group box gb_dados')
    expect(selected('Group box gb_dados')).toBe(true)
    expect(item(/^Duplicar/)).toBeInTheDocument()
    await user.keyboard('{Escape}')
    rightClick(group, 150, 45)
    expect(menu()).toHaveAccessibleName('Group box gb_dados')
    await user.keyboard('{Escape}')

    // Interior vazio: menu de criação da banda, com a seleção limpa.
    rightClick(group, 150, 120)
    expect(menu()).toHaveAccessibleName('Banda Detail')
    expect(selected('Group box gb_dados')).toBe(false)
    await user.click(item(/^Criar Text/))
    const created = texts().find((node) => node.getAttribute('aria-pressed') === 'true')!
    // Posição relativa à banda: y nativo = 120 − 30 (topo do detail).
    expect(created.style.left).toBe('150px')
    expect(created.style.top).toBe('90px')
    // O controle novo continua manipulável: o clique esquerdo no interior chega a ele.
    fireEvent.pointerDown(group, { button: 0, clientX: 30, clientY: 98 })
    fireEvent.pointerUp(window, { clientX: 30, clientY: 98 })
    fireEvent.click(group, { clientX: 30, clientY: 98, detail: 1 })
    expect(selected('Texto t_rotulo')).toBe(true)
  })
})

describe('Cenário E: espaço vazio', () => {
  it('cria no ponto do clique e o Detail cresce quando o controle passa do fim', async () => {
    const user = await open(LAYOUT_SRD)
    const detail = () => paper().querySelector<HTMLElement>('[data-band="detail"]')!
    expect(detail().style.height).toBe('120px')
    rightClick(paper(), 100, 150)
    expect(menu()).toHaveAccessibleName('Banda Detail')
    const shapes = await submenu(user, /^Criar forma/)
    await user.click(shapes.getByRole('menuitem', { name: 'Criar Rectangle' }))
    const rectangles = canvas().getAllByRole('button', { name: /^Retângulo/ })
    const created = rectangles.find((node) => node.getAttribute('aria-pressed') === 'true')!
    // y nativo = 150 − 40 (topo do detail), relativo à banda.
    expect(created.style.left).toBe('100px')
    expect(created.style.top).toBe('110px')
    // Modelo r_caixa, altura 40: base em 150 na banda; Detail = 150 + 4 de folga.
    expect(detail().style.height).toBe('154px')
    expect(screen.getByRole('tabpanel', { name: 'Propriedades' })).toBeInTheDocument()
  })

  it('Compute pede a expressão antes de criar; nada entra no documento sem ela', async () => {
    const user = await open(LAYOUT_SRD)
    rightClick(paper(), 100, 140)
    await user.click(item(/^Criar Compute…/))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    // Com o diálogo modal aberto, o resto da página fica fora da árvore de acessibilidade.
    expect(paper().querySelectorAll('[data-element-id]')).toHaveLength(7)
    await user.keyboard('{Escape}')
    expect(canvas().queryAllByRole('button', { name: /^Compute/ })).toHaveLength(0)
  })

  it('o menu nativo continua nos campos de texto e fora do desenho', async () => {
    await open(LAYOUT_SRD)
    expect(rightClick(tree().getByRole('searchbox'), 5, 5)).toBe(true)
    expect(screen.queryByRole('menu')).toBeNull()
  })
})

describe('Cenário F: árvore', () => {
  it('botão direito no item seleciona, sincroniza com o desenho e duplica', async () => {
    const user = await open(LAYOUT_SRD)
    const node = tree().getByRole('button', { name: 'Texto t_b' })
    expect(rightClick(node, 5, 5)).toBe(false)
    expect(node).toHaveAttribute('aria-current', 'true')
    expect(selected('Texto t_b')).toBe(true)
    expect(item(/^Localizar no desenho/)).toBeInTheDocument()
    await user.click(item(/^Duplicar/))
    const copy = texts().find((element) => element.getAttribute('aria-pressed') === 'true')!
    const copyId = copy.getAttribute('data-element-id')!
    expect(paper().querySelector(`[data-element-id="${copyId}"]`)).toBe(copy)
    const treeCopy = screen.getByRole('navigation', { name: 'Estrutura do DataWindow' }).querySelector(`[data-tree-id="${copyId}"]`)
    expect(treeCopy).toHaveAttribute('aria-current', 'true')
    await waitFor(() => expect(treeCopy).toHaveFocus())
  })
})

describe('Cenário G: modos Simples, Avançado e Visualizar', () => {
  it('Simples mostra as ações do dia a dia; Avançado acrescenta as técnicas; Visualizar não edita', async () => {
    const user = await open(LAYOUT_SRD)
    rightClick(control('Texto t_a'), 20, 50)
    expect(within(menu()).queryByRole('menuitem', { name: /Ver origem no SRD/ })).toBeNull()
    await user.keyboard('{Escape}')
    await user.click(details().getByRole('button', { name: 'Avançado' }))
    rightClick(control('Texto t_a'), 20, 50)
    expect(item(/^Duplicar/)).toBeInTheDocument()
    await user.click(item(/^Ver origem no SRD/))
    expect(screen.getByRole('tabpanel', { name: 'Origem no SRD' })).toBeInTheDocument()

    // Os dois modos editam o mesmo documento: duplicar no Avançado aparece no Simples.
    rightClick(control('Texto t_a'), 20, 50)
    await user.click(item(/^Duplicar/))
    await user.click(screen.getByRole('tab', { name: 'Propriedades' }))
    await user.click(details().getByRole('button', { name: 'Simples' }))
    expect(texts()).toHaveLength(5)
  })

  it('Visualizar: só ver propriedades e selecionar banda', async () => {
    const user = await open(LAYOUT_SRD, { mode: 'view' })
    rightClick(control('Texto t_a'), 20, 50)
    expect(itemNames()).toEqual(['Ver propriedades'])
    await user.keyboard('{Escape}')
    rightClick(paper(), 100, 150)
    expect(itemNames()).toEqual(['Selecionar banda'])
    expect(screen.getByText('Nenhum elemento selecionado')).toBeInTheDocument()
    await user.click(item(/^Selecionar banda/))
    expect(screen.queryByText('Nenhum elemento selecionado')).toBeNull()
  })
})

describe('Cenário H: teclado e acessibilidade', () => {
  it('Shift+F10 e tecla de menu abrem no controle com foco; setas, Esc e retorno do foco', async () => {
    const user = await open(LAYOUT_SRD)
    const node = control('Texto t_a')
    act(() => node.focus())
    fireEvent.keyDown(node, { key: 'F10', shiftKey: true })
    expect(menu()).toHaveAccessibleName('Texto t_a')
    expect(selected('Texto t_a')).toBe(true)
    await waitFor(() => expect(item(/^Editar propriedades/)).toHaveFocus())
    // O contextmenu que o navegador gera em seguida não reabre o menu em outro ponto.
    expect(rightClick(node, 0, 0)).toBe(false)
    await user.keyboard('{ArrowDown}')
    expect(item(/^Duplicar/)).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    await waitFor(() => expect(node).toHaveFocus())
    expect(selected('Texto t_a')).toBe(true)

    fireEvent.keyDown(node, { key: 'ContextMenu' })
    expect(menu()).toHaveAccessibleName('Texto t_a')
    await waitFor(() => expect(item(/^Editar propriedades/)).toHaveFocus())
    await user.keyboard('{ArrowDown}{Enter}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(texts()).toHaveLength(5)
  })

  it('árvore técnica: instrução que não é controle só oferece propriedades', async () => {
    const user = await open(LAYOUT_SRD)
    rightClick(control('Texto t_a'), 20, 50)
    await user.keyboard('{Escape}')
    // htmltable/table não são controles: pela árvore técnica, o menu só oferece propriedades.
    await user.click(screen.getByRole('checkbox', { name: 'Mostrar itens técnicos' }))
    const table = tree().getAllByRole('button').find((node) => /table/i.test(node.textContent ?? '') && !/html/i.test(node.textContent ?? ''))!
    rightClick(table, 5, 5)
    expect(within(menu()).queryByRole('menuitem', { name: /Duplicar|Excluir/ })).toBeNull()
  })
})

describe('Revisão: foco e criação de Column', () => {
  it('clicar num campo com o menu aberto fecha o menu e o foco fica no campo', async () => {
    const user = await open(LAYOUT_SRD)
    rightClick(control('Texto t_a'), 20, 50)
    const filter = tree().getByRole('searchbox')
    await user.click(filter)
    expect(screen.queryByRole('menu')).toBeNull()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(filter).toHaveFocus()
  })

  it('Inserir Column pelo submenu do espaço vazio; Ctrl+Z desfaz numa entrada', async () => {
    const user = await open(LAYOUT_SRD)
    rightClick(paper(), 100, 140)
    const fields = await submenu(user, /^Inserir Column/)
    await user.click(fields.getByRole('menuitem', { name: 'campo_a' }))
    const columns = canvas().getAllByRole('button', { name: /^Coluna / })
    expect(columns).toHaveLength(2)
    const created = columns.find((node) => node.getAttribute('aria-pressed') === 'true')!
    expect(created.style.left).toBe('100px')
    expect(created.style.top).toBe('100px')
    fireEvent.keyDown(viewport(), { key: 'z', ctrlKey: true })
    expect(canvas().getAllByRole('button', { name: /^Coluna / })).toHaveLength(1)
  })
})
