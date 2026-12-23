import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { LAYOUT_SRD, utf16 } from './fixtures'

/**
 * Cenários A a F da edição avançada (etapa 5), na interface, com o SRD fictício `LAYOUT_SRD`
 * (`units=1`: a 100% os pixels do desenho coincidem com os valores nativos). Cada cenário
 * termina exportando e reimportando o arquivo.
 */

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const tree = () => within(screen.getByRole('navigation', { name: 'Estrutura do DataWindow' }))
const layoutBar = () => within(screen.getByRole('toolbar', { name: 'Layout e controles' }))
const control = (name: string) => canvas().getByRole('button', { name })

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

async function open(bytes: Uint8Array, name = 'd_layout_ficticio.srd', user = userEvent.setup()) {
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([bytes], name))
  await screen.findByRole('navigation', { name: 'Estrutura do DataWindow' })
  return user
}

type User = ReturnType<typeof userEvent.setup>

async function exportAndReopen(user: User): Promise<string> {
  await user.click(screen.getByRole('button', { name: 'Exportar .srd' }))
  const dialog = within(await screen.findByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: 'Baixar arquivo' }))
  const bytes = new Uint8Array(await blobs.at(-1)!.arrayBuffer())
  const decoded = decodeSrdBytes(bytes)
  if (!decoded.ok) throw new Error('decodificação')
  await open(bytes, 'd_layout_ficticio_editado.srd', user)
  return decoded.text
}

/** Ctrl + clique, como o usuário faria. */
async function addToSelection(user: User, element: HTMLElement) {
  await user.keyboard('{Control>}')
  await user.click(element)
  await user.keyboard('{/Control}')
}

function geometryOf(name: string) {
  const style = control(name).style
  return { left: style.left, top: style.top, width: style.width, height: style.height }
}

async function valueOf(user: User, name: string, label: string) {
  await user.click(control(name))
  return (details().getByRole('textbox', { name: label }) as HTMLInputElement).value
}

describe('Cenário A: seleção múltipla e movimento pelo teclado', () => {
  it('move três controles juntos, mantém as distâncias, desfaz e refaz de uma vez e exporta', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(control('Texto t_a'))
    await addToSelection(user, control('Texto t_b'))
    await addToSelection(user, control('Texto t_c'))

    for (const name of ['Texto t_a', 'Texto t_b', 'Texto t_c']) expect(control(name)).toHaveAttribute('aria-pressed', 'true')
    // A referência (foco dos comandos) fica identificada, separada da seleção.
    expect(control('Texto t_c')).toHaveAttribute('data-primary', 'true')
    expect(control('Texto t_a')).not.toHaveAttribute('data-primary')
    // Seleção sincronizada com a árvore.
    for (const name of ['Texto t_a', 'Texto t_b', 'Texto t_c']) expect(tree().getByRole('button', { name })).toHaveAttribute('aria-current', 'true')
    expect(screen.getByText('3 selecionados', { selector: 'span' })).toBeInTheDocument()

    // Tecla mantida: 4 repetições viram uma operação só no histórico.
    control('Texto t_c').focus()
    await user.keyboard('{ArrowRight>4/}')
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}')
    expect(geometryOf('Texto t_a')).toMatchObject({ left: '14px', top: '14px' })
    expect(geometryOf('Texto t_b')).toMatchObject({ left: '34px', top: '40px' })
    expect(geometryOf('Texto t_c')).toMatchObject({ left: '54px', top: '80px' })
    // Controles não selecionados ficam onde estavam.
    expect(geometryOf('Coluna campo_a')).toMatchObject({ left: '200px', top: '4px' })

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(geometryOf('Texto t_a')).toMatchObject({ left: '14px', top: '4px' })
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(geometryOf('Texto t_a')).toMatchObject({ left: '10px', top: '4px' })
    expect(geometryOf('Texto t_c')).toMatchObject({ left: '50px', top: '70px' })
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    expect(geometryOf('Texto t_b')).toMatchObject({ left: '34px', top: '40px' })
    // A seleção não se perdeu com as edições.
    expect(control('Texto t_b')).toHaveAttribute('aria-pressed', 'true')

    const text = await exportAndReopen(user)
    expect(text).toContain('x="14" y="14" height="16" width="80"')
    expect(await valueOf(user, 'Texto t_b', 'X')).toBe('34')
    expect(await valueOf(user, 'Texto t_c', 'Y')).toBe('80')
  })

  it('perder o foco encerra a entrada do Undo mesmo sem keyup', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(control('Texto t_a'))
    fireEvent.keyDown(control('Texto t_a'), { key: 'ArrowRight' })
    fireEvent.keyDown(control('Texto t_a'), { key: 'ArrowRight' })
    fireEvent.blur(control('Texto t_a'))
    fireEvent.keyDown(control('Texto t_a'), { key: 'ArrowRight' })
    expect(geometryOf('Texto t_a').left).toBe('13px')
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(geometryOf('Texto t_a').left).toBe('12px')
  })

  it('setas não movem nada enquanto o usuário digita no painel', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(control('Texto t_a'))
    const field = details().getByRole('textbox', { name: 'Texto' })
    await user.click(field)
    await user.keyboard('{ArrowRight}{ArrowDown}{ArrowLeft}')
    expect(geometryOf('Texto t_a')).toMatchObject({ left: '10px', top: '4px' })
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
  })

  it('arrasta a seleção inteira com o mouse e Esc cancela um arraste em andamento', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(control('Texto t_a'))
    await addToSelection(user, control('Texto t_b'))
    fireEvent.pointerDown(control('Texto t_a'), { button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(window, { clientX: 120, clientY: 105 })
    fireEvent.pointerUp(window, { clientX: 120, clientY: 105 })
    expect(geometryOf('Texto t_a')).toMatchObject({ left: '30px', top: '9px' })
    expect(geometryOf('Texto t_b')).toMatchObject({ left: '50px', top: '35px' })

    fireEvent.pointerDown(control('Texto t_a'), { button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(window, { clientX: 150, clientY: 100 })
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.pointerUp(window, { clientX: 150, clientY: 100 })
    expect(geometryOf('Texto t_a')).toMatchObject({ left: '30px' })
    // Esc cancelou só o gesto: a seleção múltipla continua.
    expect(control('Texto t_b')).toHaveAttribute('aria-pressed', 'true')

    // Clique sem arraste num controle da seleção múltipla seleciona só ele.
    fireEvent.pointerDown(control('Texto t_a'), { button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerUp(window, { clientX: 100, clientY: 100 })
    expect(control('Texto t_a')).toHaveAttribute('aria-pressed', 'true')
    expect(control('Texto t_b')).toHaveAttribute('aria-pressed', 'false')
  })

  it('redimensiona a seleção em conjunto pela alça da referência', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(control('Texto t_a'))
    await addToSelection(user, control('Texto t_b'))
    // Só a referência tem alças em seleção múltipla.
    expect(within(control('Texto t_a')).queryAllByTestId('selection-handle')).toHaveLength(0)
    const handle = within(control('Texto t_b')).getAllByTestId('selection-handle').find((node) => node.dataset.handle === 'e')!
    fireEvent.pointerDown(handle, { button: 0, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(window, { clientX: 10, clientY: 0 })
    fireEvent.pointerUp(window, { clientX: 10, clientY: 0 })
    expect(geometryOf('Texto t_a')).toMatchObject({ width: '90px' })
    expect(geometryOf('Texto t_b')).toMatchObject({ width: '70px' })
  })

  it('seleciona por área e com Shift na árvore', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    const paper = screen.getByTestId('design-paper')
    // Banda header ocupa 0..40; detail começa em 40. Área cobre t_a (10,44) e t_b (30,70).
    fireEvent.pointerDown(paper, { button: 0, clientX: 5, clientY: 42 })
    fireEvent.pointerMove(window, { clientX: 95, clientY: 80 })
    expect(screen.getByTestId('selection-area')).toBeInTheDocument()
    fireEvent.pointerUp(window, { clientX: 95, clientY: 80 })
    expect(control('Texto t_a')).toHaveAttribute('aria-pressed', 'true')
    expect(control('Texto t_b')).toHaveAttribute('aria-pressed', 'true')
    expect(control('Texto t_c')).toHaveAttribute('aria-pressed', 'false')

    await user.click(tree().getByRole('button', { name: 'Texto t_a' }))
    await user.keyboard('{Shift>}')
    await user.click(tree().getByRole('button', { name: 'Coluna campo_a' }))
    await user.keyboard('{/Shift}')
    for (const name of ['Texto t_a', 'Texto t_b', 'Texto t_c', 'Coluna campo_a']) expect(control(name)).toHaveAttribute('aria-pressed', 'true')
    expect(control('Retângulo r_caixa')).toHaveAttribute('aria-pressed', 'false')

    // Esc reduz a seleção múltipla à referência; outro Esc limpa.
    control('Coluna campo_a').focus()
    await user.keyboard('{Escape}')
    expect(control('Texto t_a')).toHaveAttribute('aria-pressed', 'false')
    expect(control('Coluna campo_a')).toHaveAttribute('aria-pressed', 'true')
  })
})

describe('Cenário B: alinhamento e distribuição', () => {
  it('alinha à esquerda pela referência, distribui verticalmente e a reimportação confirma', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    // Indisponível com um controle só: explica o motivo.
    await user.click(control('Texto t_b'))
    await user.click(layoutBar().getByRole('button', { name: 'Alinhar à esquerda' }))
    expect(screen.getByText(/Alinhar à esquerda indisponível: selecione pelo menos 2 controles/)).toBeInTheDocument()

    await addToSelection(user, control('Texto t_c'))
    await addToSelection(user, control('Coluna campo_a'))
    await addToSelection(user, control('Texto t_a'))
    await user.click(layoutBar().getByRole('button', { name: 'Alinhar à esquerda' }))
    for (const name of ['Texto t_a', 'Texto t_b', 'Texto t_c', 'Coluna campo_a']) expect(geometryOf(name).left).toBe('10px')
    // Dimensões não mudam ao alinhar.
    expect(geometryOf('Texto t_c')).toMatchObject({ width: '100px', height: '20px' })

    await user.click(layoutBar().getByRole('button', { name: 'Distribuir verticalmente' }))
    expect(geometryOf('Coluna campo_a').top).toBe('4px')
    expect(geometryOf('Texto t_a').top).toBe('26px')
    expect(geometryOf('Texto t_b').top).toBe('48px')
    expect(geometryOf('Texto t_c').top).toBe('70px')
    // Não selecionados preservados.
    expect(geometryOf('Retângulo r_caixa')).toMatchObject({ left: '300px', top: '10px' })

    const text = await exportAndReopen(user)
    expect(text).toContain('x="10" y="26" height="16" width="80"')
    expect(text).toContain('x="10" y="48" height="16" width="60"')
    expect(await valueOf(user, 'Coluna campo_a', 'X')).toBe('10')
    expect(await valueOf(user, 'Texto t_b', 'Y')).toBe('48')
  })

  it('recusa alinhar controles de bandas diferentes, com o motivo', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(control('Texto t_a'))
    await addToSelection(user, control('Texto t_titulo'))
    const button = layoutBar().getByRole('button', { name: 'Alinhar ao topo' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button.title).toMatch(/bandas diferentes/)
  })
})

describe('Cenário C: edição de propriedades em conjunto', () => {
  it('mostra valores mistos, aplica a todos, desfaz e refaz como uma operação e exporta', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(control('Texto t_a'))
    await addToSelection(user, control('Texto t_b'))
    await addToSelection(user, control('Texto t_c'))
    expect(details().getByText('3 elementos selecionados')).toBeInTheDocument()

    const height = details().getByRole('textbox', { name: 'Tamanho (font.height)' })
    const weight = details().getByRole('textbox', { name: 'Peso (font.weight)' })
    expect(height).toHaveAttribute('placeholder', 'Valores mistos')
    expect(height).toHaveValue('')
    expect(weight).toHaveAttribute('placeholder', 'Valores mistos')
    expect(details().getByRole('textbox', { name: 'Fonte' })).toHaveValue('Arial')
    // Propriedade só de linha ou forma não aparece para Text.
    expect(details().queryByRole('textbox', { name: 'X1' })).not.toBeInTheDocument()

    await user.type(height, '-12{Enter}')
    await user.type(details().getByRole('textbox', { name: 'Peso (font.weight)' }), '700{Enter}')
    expect(details().getByRole('textbox', { name: 'Tamanho (font.height)' })).toHaveValue('-12')
    expect(details().getByRole('textbox', { name: 'Peso (font.weight)' })).toHaveValue('700')

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(details().getByRole('textbox', { name: 'Peso (font.weight)' })).toHaveAttribute('placeholder', 'Valores mistos')
    expect(details().getByRole('textbox', { name: 'Tamanho (font.height)' })).toHaveValue('-12')
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    expect(details().getByRole('textbox', { name: 'Peso (font.weight)' })).toHaveValue('700')

    await user.click(details().getByRole('tab', { name: /Alterações/ }))
    expect(details().getByRole('tab', { name: 'Alterações (5)' })).toBeInTheDocument()

    const text = await exportAndReopen(user)
    expect(text.match(/font\.height="-12"/g)).toHaveLength(3)
    expect(text).toContain('font.height="-10" font.weight="400" name=t_titulo')
    expect(await valueOf(user, 'Texto t_b', 'Tamanho (font.height)')).toBe('-12')
    expect(await valueOf(user, 'Texto t_a', 'Peso (font.weight)')).toBe('700')
  })

  it('sem propriedades em comum, explica e oferece a seleção individual', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(tree().getByRole('button', { name: 'Detail' }))
    await addToSelection(user, tree().getByRole('button', { name: 'Texto t_a' }))
    expect(details().getByRole('note')).toHaveTextContent(/não são controles desenhados/)
    await user.click(details().getByText('Elementos selecionados'))
    await user.click(details().getByRole('button', { name: 'Texto t_a' }))
    expect(details().getByRole('textbox', { name: 'Texto' })).toHaveValue('Primeiro')
  })
})

describe('Cenário D: inclusão de propriedade ausente', () => {
  it('inclui font.italic num Text que não o tinha, altera o valor, desfaz e a reimportação confirma', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(control('Texto t_a'))
    expect(details().queryByRole('switch', { name: 'Itálico (font.italic)' })).not.toBeInTheDocument()
    await user.click(details().getByText(/Propriedades ausentes no SRD/))
    await user.click(details().getByRole('button', { name: 'Incluir Itálico (font.italic) = Não' }))

    const toggle = details().getByRole('switch', { name: 'Itálico (font.italic)' })
    expect(toggle).toHaveAttribute('aria-checked', 'false')
    expect(details().getByText('incluído')).toBeInTheDocument()
    await user.click(toggle)
    expect(details().getByRole('switch', { name: 'Itálico (font.italic)' })).toHaveAttribute('aria-checked', 'true')
    expect(control('Texto t_a').firstElementChild).toHaveStyle({ fontStyle: 'italic' })

    // Undo tira o valor novo; outro Undo tira o atributo.
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(details().queryByRole('switch', { name: 'Itálico (font.italic)' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    await user.click(screen.getByRole('button', { name: 'Refazer' }))

    // Atributo de texto incluído pelo campo.
    await user.type(details().getByRole('textbox', { name: 'Incluir Cor de fundo' }), '255{Enter}')
    expect(details().getByRole('textbox', { name: 'Cor de fundo' })).toHaveValue('255')

    const text = await exportAndReopen(user)
    expect(text).toContain('name=t_a visible="1" font.italic="1" background.color="255" )')
    expect(text.match(/font\.italic/g)).toHaveLength(2)
    await user.click(control('Texto t_a'))
    expect(details().getByRole('switch', { name: 'Itálico (font.italic)' })).toHaveAttribute('aria-checked', 'true')
    // Depois da reimportação, o atributo é existente, não "incluído".
    expect(details().queryByText('incluído')).not.toBeInTheDocument()
  })
})

describe('Cenário E: duplicação e exclusão', () => {
  it('duplica um Text com identidade própria, altera a cópia, exclui outro, desfaz a exclusão e exporta', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(control('Texto t_b'))
    await user.keyboard('{Control>}d{/Control}')

    const copy = control('Texto t_b_1')
    expect(copy).toHaveAttribute('aria-pressed', 'true')
    expect(control('Texto t_b')).toHaveAttribute('aria-pressed', 'false')
    expect(geometryOf('Texto t_b_1')).toMatchObject({ left: '38px', top: '38px', width: '60px' })
    expect(copy.dataset.elementId).not.toBe(control('Texto t_b').dataset.elementId)
    expect(tree().getByRole('button', { name: 'Texto t_b_1' })).toBeInTheDocument()

    const field = details().getByRole('textbox', { name: 'Texto' })
    await user.clear(field)
    await user.type(field, 'Cópia')
    await user.tab()
    expect(control('Texto t_b_1')).toHaveTextContent('Cópia')
    expect(control('Texto t_b')).toHaveTextContent('Segundo')

    await user.click(control('Texto t_c'))
    await user.keyboard('{Delete}')
    expect(canvas().queryByRole('button', { name: 'Texto t_c' })).not.toBeInTheDocument()
    expect(tree().queryByRole('button', { name: 'Texto t_c' })).not.toBeInTheDocument()
    // O controle focado sumiu: o foco fica no desenho e Ctrl+Z ainda chega ao editor.
    expect(screen.getByTestId('layout-viewport')).toHaveFocus()
    await user.keyboard('{Control>}z{/Control}')
    expect(control('Texto t_c')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))

    // Excluir estrutura não é permitido: a ação explica.
    await user.click(tree().getByRole('button', { name: 'Detail' }))
    const remove = layoutBar().getByRole('button', { name: 'Excluir' })
    expect(remove).toHaveAttribute('aria-disabled', 'true')
    expect(remove.title).toMatch(/não pode ser excluído/)

    const text = await exportAndReopen(user)
    expect(text).toContain('text="Cópia"')
    expect(text).toContain('name=t_b_1 visible="1" )')
    expect(text).toContain('name=t_c ')
    expect(await valueOf(user, 'Texto t_b_1', 'Texto')).toBe('Cópia')
    expect(await valueOf(user, 'Texto t_b', 'Texto')).toBe('Segundo')
  })

  it('exclui vários com confirmação; a definição da coluna (table) permanece', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    await user.click(control('Coluna campo_a'))
    await addToSelection(user, control('Retângulo r_caixa'))
    await user.click(layoutBar().getByRole('button', { name: 'Excluir' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.click(dialog.getByRole('button', { name: 'Excluir' }))
    expect(canvas().queryByRole('button', { name: 'Coluna campo_a' })).not.toBeInTheDocument()
    const text = await exportAndReopen(user)
    expect(text).not.toContain('column(band=detail')
    expect(text).not.toContain('rectangle(')
    expect(text).toContain('table(column=(type=char(10) updatewhereclause=yes name=campo_a')
  })
})

describe('Cenário F: criação de controles', () => {
  it('cria Text, Line e Rectangle a partir de modelos do próprio arquivo, edita e exporta', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(LAYOUT_SRD, 'le'))
    const paper = () => screen.getByTestId('design-paper')

    // Text com clique simples na banda detail (y 40 + 90): tamanho do modelo.
    await user.click(layoutBar().getByRole('button', { name: 'Criar Text' }))
    expect(screen.getByRole('note')).toHaveTextContent(/modelo do próprio arquivo/)
    fireEvent.pointerDown(paper(), { button: 0, clientX: 150, clientY: 130 })
    fireEvent.pointerUp(window, { clientX: 150, clientY: 130 })
    const text = control('Texto t_titulo_1')
    expect(text).toHaveAttribute('aria-pressed', 'true')
    expect(geometryOf('Texto t_titulo_1')).toMatchObject({ left: '150px', top: '90px', width: '120px', height: '16px' })
    const field = details().getByRole('textbox', { name: 'Texto' })
    await user.clear(field)
    await user.type(field, 'Criado')
    await user.tab()

    // Line arrastada no header.
    await user.click(layoutBar().getByRole('button', { name: 'Criar Line' }))
    fireEvent.pointerDown(paper(), { button: 0, clientX: 20, clientY: 30 })
    fireEvent.pointerMove(window, { clientX: 220, clientY: 30 })
    expect(screen.getByTestId('create-preview')).toBeInTheDocument()
    fireEvent.pointerUp(window, { clientX: 220, clientY: 30 })
    expect(details().getByRole('textbox', { name: 'X2' })).toHaveValue('220')

    // Rectangle arrastado na detail.
    await user.click(layoutBar().getByRole('button', { name: 'Criar Rectangle' }))
    fireEvent.pointerDown(paper(), { button: 0, clientX: 400, clientY: 50 })
    fireEvent.pointerMove(window, { clientX: 450, clientY: 90 })
    fireEvent.pointerUp(window, { clientX: 450, clientY: 90 })
    expect(geometryOf('Retângulo r_caixa_1')).toMatchObject({ left: '400px', top: '10px', width: '50px', height: '40px' })
    await user.clear(details().getByRole('textbox', { name: 'Largura' }))
    await user.type(details().getByRole('textbox', { name: 'Largura' }), '70{Enter}')

    await user.click(details().getByRole('tab', { name: /Alterações/ }))
    expect(within(details().getByRole('list', { name: 'Alterações' })).getAllByText('Controle novo')).toHaveLength(3)

    const exported = await exportAndReopen(user)
    expect(exported).toContain('band=detail alignment="0" text="Criado"')
    expect(exported).toContain('name=l_base_1')
    expect(exported).toContain('x="400" y="10" height="40" width="70"')
    // Entram depois do último controle, antes de htmltable.
    expect(exported.indexOf('name=r_caixa_1')).toBeLessThan(exported.indexOf('htmltable('))
    expect(await valueOf(user, 'Texto t_titulo_1', 'Texto')).toBe('Criado')
    expect(control('Linha l_base_1')).toBeInTheDocument()
  })

  it('sem modelo do tipo no arquivo e sem modelo sintético (Button), a criação fica indisponível com o motivo', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    await open(utf16(LAYOUT_SRD, 'le'))
    const button = layoutBar().getByRole('button', { name: 'Criar Button' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button.title).toMatch(/modelo/)
    // Line sem modelo no arquivo usa o modelo sintético (etapa 7).
    expect(layoutBar().getByRole('button', { name: 'Criar Line' })).not.toHaveAttribute('aria-disabled')
  })
})
