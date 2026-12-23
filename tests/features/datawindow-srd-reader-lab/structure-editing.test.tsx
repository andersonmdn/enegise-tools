import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { STRUCTURE_SRD, STRUCTURE_TABLE, utf16 } from './fixtures'

/**
 * Cenários A a D da etapa 6 (Columns, Compute, criação ampliada e dependências), na interface,
 * com o SRD fictício `STRUCTURE_SRD` (`units=1`: a 100% os pixels coincidem com os valores
 * nativos). Bandas no desenho: header 0–40, detail 40–140, summary 140–170. Cada cenário termina
 * exportando e reimportando o arquivo.
 */

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const side = () => within(screen.getByRole('complementary', { name: 'Estrutura' }))
const layoutBar = () => within(screen.getByRole('toolbar', { name: 'Layout e controles' }))
const control = (name: string) => canvas().getByRole('button', { name })
const paper = () => screen.getByTestId('design-paper')
const undo = () => screen.getByRole('button', { name: 'Desfazer' })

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

async function open(bytes: Uint8Array, name = 'd_estrutura_ficticia.srd', user = userEvent.setup()) {
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([bytes], name))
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
  expect(decoded.encoding).toBe('utf-16le')
  expect(decoded.bom).toBe(true)
  await open(bytes, 'd_estrutura_ficticia_editado.srd', user)
  return decoded.text
}

/** Clique (sem arraste) no ponto da folha, com a ferramenta ativa. */
function clickPaper(x: number, y: number) {
  fireEvent.pointerDown(paper(), { button: 0, clientX: x, clientY: y })
  fireEvent.pointerUp(window, { clientX: x, clientY: y })
}

async function setField(user: User, label: string, value: string) {
  const field = details().getByRole('textbox', { name: label })
  await user.clear(field)
  await user.type(field, `${value}{Enter}`)
}

describe('Cenário A: Column ligada a um campo da fonte de dados', () => {
  it('lista os campos, insere uma Column para um campo sem objeto visual, edita, exporta e reimporta', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(STRUCTURE_SRD, 'le'))
    await user.click(side().getByRole('tab', { name: 'Campos de dados (4)' }))
    const fields = within(side().getByRole('region', { name: 'Campos de dados' }))
    expect(fields.getByText('Número decimal (2 casas)')).toBeInTheDocument()
    expect(fields.getAllByText('Não usado no layout')).toHaveLength(2)

    // Etapa 7: campo já representado aceita outro objeto visual.
    const used = fields.getByRole('button', { name: 'Inserir outro objeto de nome_ficticio no layout' })
    expect(used).not.toHaveAttribute('aria-disabled')
    expect(fields.getAllByTestId('field-usage-count').map((node) => node.dataset.count)).toEqual(['1', '1', '0', '0'])

    await user.click(fields.getByRole('button', { name: 'Inserir valor no layout' }))
    expect(screen.getByRole('note')).toHaveTextContent(/Inserir Column valor/)
    clickPaper(200, 110)

    const column = control('Coluna valor')
    expect(column).toHaveAttribute('aria-pressed', 'true')
    expect(column.style).toMatchObject({ left: '200px', top: '70px', width: '150px' })
    // Propriedades contextuais de Column, campo de dados e herança do modelo.
    expect(within(details().getByRole('region', { name: 'Campo de dados' })).getByText('decimal(2)')).toBeInTheDocument()
    expect(details().getByText(/Herdados do modelo, revise: format, tabsequence/)).toBeInTheDocument()
    expect(details().getByRole('textbox', { name: 'Ordem de tabulação (tabsequence)' })).toHaveValue('10')
    await setField(user, 'Formato', '#,##0.00')
    await setField(user, 'Ordem de tabulação (tabsequence)', '30')

    // O campo passa a constar como usado (1 objeto), e a inserção oferece outro objeto.
    expect(within(side().getByRole('region', { name: 'Campos de dados' })).getByRole('button', { name: 'Inserir outro objeto de valor no layout' })).not.toHaveAttribute('aria-disabled')

    // Undo: tabsequence, formato e a Column; Redo devolve tudo.
    await user.click(undo())
    await user.click(undo())
    await user.click(undo())
    expect(canvas().queryByRole('button', { name: 'Coluna valor' })).not.toBeInTheDocument()
    for (let i = 0; i < 3; i++) await user.click(screen.getByRole('button', { name: 'Refazer' }))

    const text = await exportAndReopen(user)
    // A definição da fonte de dados é a mesma, byte a byte no texto.
    expect(text).toContain(STRUCTURE_TABLE)
    expect(text).toContain('column(band=detail id=3 alignment="0" tabsequence=30 border="0" color="0" x="200" y="70" height="16" width="150" format="#,##0.00" name=valor ')
    await user.click(side().getByRole('tab', { name: 'Campos de dados (4)' }))
    expect(within(side().getByRole('region', { name: 'Campos de dados' })).getAllByText('Não usado no layout')).toHaveLength(1)
    await user.click(control('Coluna valor'))
    expect(details().getByRole('textbox', { name: 'Formato' })).toHaveValue('#,##0.00')
  })
})

describe('Cenário B: Compute', () => {
  it('cria com a expressão informada, edita posição e formato, exporta e preserva a expressão', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(STRUCTURE_SRD, 'le'))

    // Cancelar o diálogo não cria nada.
    await user.click(layoutBar().getByRole('button', { name: 'Criar Compute' }))
    clickPaper(30, 150)
    let dialog = within(await screen.findByRole('dialog', { name: 'Novo Compute' }))
    expect(dialog.getByRole('button', { name: 'Criar Compute' })).toBeDisabled()
    await user.click(dialog.getByRole('button', { name: 'Cancelar' }))
    expect(undo()).toBeDisabled()

    await user.click(layoutBar().getByRole('button', { name: 'Criar Compute' }))
    clickPaper(30, 150)
    dialog = within(await screen.findByRole('dialog', { name: 'Novo Compute' }))
    await user.type(dialog.getByRole('textbox', { name: 'Expressão' }), 'if(valor > 0, "sim", "nao")')
    await user.click(dialog.getByRole('button', { name: 'Criar Compute' }))

    const compute = control('Compute c_total_1')
    expect(compute.style).toMatchObject({ left: '30px', top: '10px' })
    expect(details().getByRole('textbox', { name: 'Expressão' })).toHaveValue('if(valor > 0, "sim", "nao")')
    // O nome novo não é citado; o desenho mostra a expressão como texto, sem avaliar.
    expect(details().getByText('Nenhuma expressão conhecida do documento cita este nome.')).toBeInTheDocument()
    expect(compute).toHaveTextContent('if(valor > 0, "sim", "nao")')

    await setField(user, 'X', '40')
    await setField(user, 'Formato', '0.00')
    const field = details().getByRole('textbox', { name: 'Expressão' })
    await user.clear(field)
    await user.type(field, 'valor * 2')
    await user.tab()

    const text = await exportAndReopen(user)
    expect(text).toContain('expression="valor * 2" border="0" color="0" x="40" y="10" height="16" width="80" format="0.00" name=c_total_1')
    // A expressão do modelo não foi copiada nem alterada.
    expect(text.match(/sum\(quantidade for all\)/g)).toHaveLength(1)
    await user.click(control('Compute c_total_1'))
    expect(details().getByRole('textbox', { name: 'Expressão' })).toHaveValue('valor * 2')
  })
})

describe('Cenário C: controles adicionais pela paleta', () => {
  it('cria Button e Ellipse a partir de modelos do arquivo, edita, exporta e reimporta', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(STRUCTURE_SRD, 'le'))
    // Sem modelo no arquivo, Line usa o modelo sintético (etapa 7).
    expect(layoutBar().getByRole('button', { name: 'Criar Line' })).not.toHaveAttribute('aria-disabled')

    await user.click(layoutBar().getByRole('button', { name: 'Criar Button' }))
    clickPaper(100, 10)
    expect(control('Botão b_ok_1').style).toMatchObject({ left: '100px', top: '10px', width: '60px' })
    expect(details().getByText(/Herdados do modelo, revise: action/)).toBeInTheDocument()
    const text = details().getByRole('textbox', { name: 'Texto' })
    expect(text).toHaveValue('Botão')
    await user.clear(text)
    await user.type(text, 'Salvar')
    await user.tab()

    await user.click(layoutBar().getByRole('button', { name: 'Criar Ellipse' }))
    fireEvent.pointerDown(paper(), { button: 0, clientX: 560, clientY: 50 })
    fireEvent.pointerMove(window, { clientX: 600, clientY: 80 })
    fireEvent.pointerUp(window, { clientX: 600, clientY: 80 })
    expect(control('Elipse e_marca_1').style).toMatchObject({ left: '560px', top: '10px', width: '40px', height: '30px' })

    const exported = await exportAndReopen(user)
    expect(exported).toContain('button(band=header text="Salvar"')
    expect(exported).toContain('name=e_marca_1')
    expect(exported.indexOf('name=e_marca_1')).toBeLessThan(exported.indexOf('htmltable('))
    expect(exported).toContain(STRUCTURE_TABLE)
    await user.click(control('Botão b_ok_1'))
    expect(details().getByRole('textbox', { name: 'Texto' })).toHaveValue('Salvar')
  })
})

describe('Cenário D: dependências antes de excluir', () => {
  it('bloqueia o que quebraria referências, avisa o que não quebra e exclui só depois de confirmar', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(utf16(STRUCTURE_SRD, 'le'))

    // Compute citado por outro Compute: bloqueado, documento intacto.
    await user.click(control('Compute c_total'))
    expect(within(details().getByRole('region', { name: 'Referências conhecidas' })).getByText('c_dobro', { exact: false })).toBeInTheDocument()
    const remove = layoutBar().getByRole('button', { name: 'Excluir' })
    expect(remove).toHaveAttribute('aria-disabled', 'true')
    expect(remove.title).toMatch(/citado por compute c_dobro/)
    await user.keyboard('{Delete}')
    expect(screen.getByText(/Excluir indisponível: compute c_total é citado/)).toBeInTheDocument()
    expect(control('Compute c_total')).toBeInTheDocument()
    expect(undo()).toBeDisabled()

    // Column cuja propriedade é citada numa expressão: bloqueada.
    await user.click(control('Coluna nome_ficticio'))
    expect(layoutBar().getByRole('button', { name: 'Excluir' }).title).toMatch(/nome\.propriedade/)

    // Selecionar quem cita junto libera a exclusão do Compute.
    await user.click(control('Compute c_total'))
    await user.keyboard('{Control>}')
    await user.click(control('Compute c_dobro'))
    await user.keyboard('{/Control}')
    expect(layoutBar().getByRole('button', { name: 'Excluir' })).not.toHaveAttribute('aria-disabled')
    await user.keyboard('{Escape}{Escape}')

    // Column citada só pelo valor do dado: aviso e confirmação.
    await user.click(control('Coluna quantidade'))
    await user.click(layoutBar().getByRole('button', { name: 'Excluir' }))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByRole('list', { name: 'Avisos' })).toHaveTextContent(/a definição continua em table/)
    await user.click(dialog.getByRole('button', { name: 'Excluir' }))
    expect(canvas().queryByRole('button', { name: 'Coluna quantidade' })).not.toBeInTheDocument()

    const text = await exportAndReopen(user)
    expect(text).not.toContain('column(band=detail id=2')
    expect(text).toContain(STRUCTURE_TABLE)
    expect(text).toContain('expression="sum(quantidade for all)"')
    await user.click(side().getByRole('tab', { name: 'Campos de dados (4)' }))
    expect(within(side().getByRole('region', { name: 'Campos de dados' })).getByRole('button', { name: 'Inserir quantidade no layout' })).not.toHaveAttribute('aria-disabled')
  })
})
