import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { LAB_SRD, SECRET, utf16, utf8 } from './fixtures'

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const docState = () => screen.getByRole('status', { name: /Estado do documento/ })

/** Download capturado: o Blob entregue ao navegador e o nome escolhido. */
let blobs: Blob[]
let names: string[]
let revoke: ReturnType<typeof vi.fn>

beforeEach(() => {
  blobs = []
  names = []
  revoke = vi.fn()
  vi.stubGlobal('URL', Object.assign(Object.create(URL), {
    createObjectURL: (blob: Blob) => {
      blobs.push(blob)
      return 'blob:teste'
    },
    revokeObjectURL: revoke,
  }))
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download)
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

async function open(bytes: Uint8Array, name = 'd_lab_ficticio.srd', user = userEvent.setup()) {
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([bytes], name))
  await screen.findByRole('navigation', { name: 'Estrutura do DataWindow' })
  return user
}

async function setField(user: ReturnType<typeof userEvent.setup>, label: string, value: string) {
  const field = details().getByRole('textbox', { name: label })
  await user.clear(field)
  await user.type(field, value)
  await user.tab()
}

async function exportFile(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Exportar .srd' }))
  const dialog = within(await screen.findByRole('dialog'))
  expect(dialog.getByLabelText('Nome do arquivo')).toHaveValue('d_lab_ficticio_editado.srd')
  await user.click(dialog.getByRole('button', { name: 'Baixar arquivo' }))
  const blob = blobs.at(-1)!
  return new Uint8Array(await blob.arrayBuffer())
}

describe('Editor de SRD: ciclo completo de edição', () => {
  it('edita texto, X, Y, largura e altura de um Text, exporta e a reimportação confirma', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const original = utf16(LAB_SRD, 'le')
    const user = await open(original)
    expect(docState()).toHaveTextContent('Original')

    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    await setField(user, 'Texto', 'Rótulo "novo" ~ é')
    await setField(user, 'X', '150')
    await setField(user, 'Y', '12')
    await setField(user, 'Largura', '200')
    await setField(user, 'Altura', '20')

    // O desenho mudou sem reimportar; a seleção continua no mesmo controle.
    const text = canvas().getByRole('button', { name: 'Texto t_nome' })
    expect(text).toHaveAttribute('aria-pressed', 'true')
    expect(text).toHaveTextContent('Rótulo "novo" ~ é')
    expect(text).toHaveStyle({ left: '150px', top: '12px', width: '200px', height: '20px' })
    expect(details().getByRole('textbox', { name: 'X' })).toHaveValue('150')
    expect(docState()).toHaveTextContent('Modificado')

    await user.click(details().getByRole('tab', { name: /Alterações/ }))
    expect(details().getByRole('tab', { name: 'Alterações (5)' })).toBeInTheDocument()
    expect(within(details().getByRole('list', { name: 'Alterações' })).getAllByRole('listitem')).toHaveLength(5)

    const bytes = await exportFile(user)
    expect(names).toEqual(['d_lab_ficticio_editado.srd'])
    await vi.waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:teste'))
    expect(docState()).toHaveTextContent('Exportado')
    // Mesma codificação e BOM do original.
    expect([...bytes.slice(0, 2)]).toEqual([0xff, 0xfe])

    await open(bytes, 'd_lab_ficticio_editado.srd', user)
    expect(docState()).toHaveTextContent('Original')
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    expect(details().getByRole('textbox', { name: 'Texto' })).toHaveValue('Rótulo "novo" ~ é')
    for (const [label, value] of [['X', '150'], ['Y', '12'], ['Largura', '200'], ['Altura', '20']]) {
      expect(details().getByRole('textbox', { name: label })).toHaveValue(value)
    }
  })

  it('Column e Line: geometria pelo painel; o original fica preservado', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf8(LAB_SRD))
    await user.click(canvas().getByRole('button', { name: 'Coluna SEGREDO_NOME' }))
    await setField(user, 'X', '40')
    await setField(user, 'Largura', '180')
    expect(canvas().getByRole('button', { name: 'Coluna SEGREDO_NOME' })).toHaveStyle({ left: '40px', width: '180px' })

    await user.click(canvas().getByRole('button', { name: 'Linha l_sep' }))
    await setField(user, 'Y1', '30')
    await setField(user, 'Y2', '30')

    const text = new TextDecoder().decode(await exportFile(user))
    expect(text).toContain('column(band=detail id=1 alignment="0" border="0" color="0" x="40" y="4" height="16" width="180"')
    expect(text).toContain('line(band=header x1="0" y1="30" x2="400" y2="30"')
    expect(text.split('\r\n').length).toBe(LAB_SRD.split('\r\n').length)
    // O resto do arquivo é o original.
    expect(text.replace('x="40" y="4" height="16" width="180"', 'x="10" y="4" height="16" width="200"').replace('y1="30" x2="400" y2="30"', 'y1="38" x2="400" y2="38"')).toBe(LAB_SRD)
  })

  it('desfazer e refazer; nova alteração depois de desfazer descarta o refazer', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf8(LAB_SRD))
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    await setField(user, 'X', '50')
    await setField(user, 'X', '60')
    const node = () => canvas().getByRole('button', { name: 'Texto t_nome' })
    expect(node()).toHaveStyle({ left: '60px' })

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(node()).toHaveStyle({ left: '50px' })
    expect(details().getByRole('textbox', { name: 'X' })).toHaveValue('50')
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(node()).toHaveStyle({ left: '10px' })
    expect(docState()).toHaveTextContent('Original')
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeDisabled()

    // Atalhos do teclado, fora dos campos.
    node().focus()
    await user.keyboard('{Control>}y{/Control}')
    expect(node()).toHaveStyle({ left: '50px' })
    await user.keyboard('{Control>}z{/Control}')
    expect(node()).toHaveStyle({ left: '10px' })

    await setField(user, 'Y', '9')
    expect(screen.getByRole('button', { name: 'Refazer' })).toBeDisabled()
  })

  it('valor inválido não entra no documento e é explicado', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf8(LAB_SRD))
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    await setField(user, 'X', '1,5')
    expect(details().getByRole('alert')).toHaveTextContent('número inteiro')
    expect(docState()).toHaveTextContent('Original')
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeDisabled()
  })

  it('mover e redimensionar no desenho usam o mesmo histórico', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf8(LAB_SRD))
    const node = () => canvas().getByRole('button', { name: 'Texto t_nome' })
    fireEvent.pointerDown(node(), { button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(window, { clientX: 130, clientY: 105 })
    fireEvent.pointerUp(window, { clientX: 130, clientY: 105 })
    expect(node()).toHaveStyle({ left: '40px', top: '13px' })
    expect(details().getByRole('textbox', { name: 'X' })).toHaveValue('40')

    const handle = node().querySelector('[data-handle="se"]')!
    fireEvent.pointerDown(handle, { button: 0, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(window, { clientX: 30, clientY: 4 })
    fireEvent.pointerUp(window, { clientX: 30, clientY: 4 })
    expect(node()).toHaveStyle({ width: '150px', height: '20px' })

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(node()).toHaveStyle({ width: '120px', height: '16px', left: '40px' })
    // Um clique sem arraste não altera nada.
    fireEvent.pointerDown(node(), { button: 0, clientX: 5, clientY: 5 })
    fireEvent.pointerUp(window, { clientX: 6, clientY: 5 })
    expect(screen.getByRole('button', { name: 'Refazer' })).toBeEnabled()
  })

  it('o clique que termina um arraste fora do controle não desfaz a seleção', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    await open(utf8(LAB_SRD))
    const node = () => canvas().getByRole('button', { name: 'Texto t_nome' })
    fireEvent.pointerDown(node(), { button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(window, { clientX: 100, clientY: 400 })
    fireEvent.pointerUp(window, { clientX: 100, clientY: 400 })
    fireEvent.click(screen.getByTestId('layout-viewport'))
    expect(node()).toHaveAttribute('aria-pressed', 'true')
    // O limite da banda só vale durante o gesto: y vai até a última linha da banda (altura 40).
    expect(details().getByRole('textbox', { name: 'Y' })).toHaveValue('39')
  })

  it('com o diálogo de exportação aberto, atalhos não mudam o documento', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf8(LAB_SRD))
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    await setField(user, 'X', '90')
    await user.click(screen.getByRole('button', { name: 'Exportar .srd' }))
    const dialog = within(await screen.findByRole('dialog'))
    dialog.getByRole('button', { name: 'Cancelar' }).focus()
    await user.keyboard('{Control>}z{/Control}')
    await user.click(dialog.getByRole('button', { name: 'Baixar arquivo' }))
    expect(new TextDecoder().decode(await blobs.at(-1)!.arrayBuffer())).toContain('x="90"')
    expect(docState()).toHaveTextContent('Exportado')
  })

  it('pede confirmação antes de descartar alterações não exportadas; restaurar volta ao original', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf8(LAB_SRD))
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    await setField(user, 'X', '70')

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.click(dialog.getByRole('button', { name: 'Continuar editando' }))
    expect(canvas().getByRole('button', { name: 'Texto t_nome' })).toHaveStyle({ left: '70px' })

    await user.click(details().getByRole('tab', { name: /Alterações/ }))
    await user.click(details().getByRole('button', { name: 'Restaurar original' }))
    expect(docState()).toHaveTextContent('Original')
    expect(canvas().getByRole('button', { name: 'Texto t_nome' })).toHaveStyle({ left: '10px' })

    await user.click(details().getByRole('tab', { name: 'Propriedades' }))
    await setField(user, 'X', '80')
    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Descartar e fechar' }))
    expect(screen.getByText('Nenhum arquivo aberto')).toBeInTheDocument()
    expect(screen.queryByText(new RegExp(SECRET))).toBeNull()
  })

  it('editar e exportar não usa rede, armazenamento nem console', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const spies = [
      vi.spyOn(XMLHttpRequest.prototype, 'open'),
      vi.spyOn(Storage.prototype, 'setItem'),
      ...(['log', 'info', 'warn', 'error', 'debug'] as const).map((method) => vi.spyOn(console, method)),
    ]
    const before = window.location.href
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf8(LAB_SRD))
    await user.click(canvas().getByRole('button', { name: 'Texto t_nome' }))
    await setField(user, 'Texto', 'SEGREDO_EDITADO')
    await exportFile(user)
    expect(fetchSpy).not.toHaveBeenCalled()
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    expect(window.location.href).toBe(before)
  })
})
