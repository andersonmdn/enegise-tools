import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { BETA_VERSION, RELEASE_NOTES } from '@/features/datawindow-srd-reader-lab/components/beta'
import { decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { GROUPBOX_SRD, GROUPBOX_SRD_LINES, utf16 } from './fixtures'

/**
 * Experiência PO (introduzida em 0.1.0-beta.2), cenários A a E do pedido, com o SRD fictício `GROUPBOX_SRD`
 * (`units=1`, zoom 1 no jsdom: coordenadas de tela = valores nativos; banda detail começa em y=30).
 */

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const tree = () => within(screen.getByRole('navigation', { name: 'Estrutura do DataWindow' }))
const side = () => within(screen.getByRole('complementary', { name: 'Estrutura' }))
const control = (name: string) => canvas().getByRole('button', { name })
const selected = (name: string) => control(name).getAttribute('aria-pressed') === 'true'
const TABLE = GROUPBOX_SRD_LINES.slice(7, 10).join('\r\n')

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

async function open(mode: 'view' | 'edit' = 'edit', bytes = utf16(GROUPBOX_SRD, 'le'), user = userEvent.setup()) {
  render(<SrdReaderLabPage initialMode={mode} />)
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([bytes], 'd_grupo_ficticio.srd'))
  await screen.findByRole('region', { name: 'Visualização do DataWindow' })
  return user
}

async function exportText(user: User): Promise<string> {
  await user.click(screen.getByRole('button', { name: 'Exportar .srd' }))
  const dialog = within(await screen.findByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: 'Baixar arquivo' }))
  const decoded = decodeSrdBytes(new Uint8Array(await blobs.at(-1)!.arrayBuffer()))
  if (!decoded.ok) throw new Error('decodificação')
  return decoded.text
}

async function reopen(user: User, text: string) {
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf16(text, 'le')], 'd_grupo_ficticio_editado.srd'))
  await screen.findByRole('region', { name: 'Visualização do DataWindow' })
}

async function setText(user: User, label: string, value: string) {
  const field = details().getByRole('textbox', { name: label })
  await user.clear(field)
  // Sair do campo confirma em qualquer editor (textos longos usam Enter para quebrar linha).
  await user.type(field, value)
  await user.tab()
}

/** Pressiona o ponteiro sobre o elemento de cima (o GroupBox) no ponto dado, como o navegador faria. */
function pressAt(element: HTMLElement, x: number, y: number) {
  fireEvent.pointerDown(element, { button: 0, clientX: x, clientY: y })
  fireEvent.pointerUp(window, { clientX: x, clientY: y })
  fireEvent.click(element, { clientX: x, clientY: y, detail: 1 })
}

describe('Cenário A: árvore Bandas e controles', () => {
  it('mostra só bandas e controles visuais; itens técnicos ficam numa opção, e a seleção acompanha desenho e painel', async () => {
    const user = await open('view')
    await user.click(screen.getByRole('button', { name: 'Estrutura' }))
    expect(side().getByRole('tab', { name: 'Bandas e controles' })).toHaveAttribute('aria-selected', 'true')
    for (const name of ['Texto t_cabecalho', 'Coluna campo_codigo', 'Texto t_rotulo', 'Group box gb_dados', 'Compute c_total']) {
      expect(tree().getByRole('button', { name })).toBeInTheDocument()
    }
    // Técnico: fonte de dados, colunas da tabela, opções e metadados ficam fora.
    expect(tree().queryByRole('button', { name: /^table/ })).toBeNull()
    expect(tree().queryByRole('button', { name: 'Coluna da tabela campo_extra' })).toBeNull()
    expect(tree().queryByRole('button', { name: /^(datawindow|release|htmltable)/ })).toBeNull()
    expect(tree().queryByText('Fonte de dados')).toBeNull()

    await user.click(tree().getByRole('button', { name: 'Coluna campo_codigo' }))
    expect(selected('Coluna campo_codigo')).toBe(true)
    expect(within(details().getByTestId('inspector')).getByRole('heading', { name: 'Coluna campo_codigo' })).toBeInTheDocument()

    // A opção técnica traz tudo de volta, sem perder a seleção nem mudar o documento.
    await user.click(tree().getByRole('checkbox', { name: 'Mostrar itens técnicos' }))
    expect(tree().getByRole('button', { name: 'Coluna da tabela campo_extra' })).toBeInTheDocument()
    expect(tree().getByText('Fonte de dados')).toBeInTheDocument()
    expect(selected('Coluna campo_codigo')).toBe(true)
    expect(tree().getByRole('button', { name: 'Coluna campo_codigo' })).toHaveAttribute('aria-current', 'true')
  })

  it('item técnico selecionado por outro caminho: a lista simples avisa e oferece a opção técnica', async () => {
    const user = await open('edit')
    await user.click(tree().getByRole('checkbox', { name: 'Mostrar itens técnicos' }))
    await user.click(tree().getByRole('button', { name: 'Coluna da tabela campo_extra' }))
    await user.click(tree().getByRole('checkbox', { name: 'Mostrar itens técnicos' }))
    expect(tree().getByRole('note')).toHaveTextContent('O item selecionado é técnico e não aparece nesta lista.')
    await user.click(within(tree().getByRole('note')).getByRole('button', { name: 'Mostrar itens técnicos' }))
    expect(tree().getByRole('button', { name: 'Coluna da tabela campo_extra' })).toHaveAttribute('aria-current', 'true')
  })
})

describe('Cenário B: Campos de dados', () => {
  it('nome, tipo em texto e uso no layout, com rótulos; inserir não muda a fonte de dados', async () => {
    const user = await open('edit')
    await user.click(side().getByRole('tab', { name: 'Campos de dados (2)' }))
    const fields = within(side().getByRole('region', { name: 'Campos de dados' }))
    expect(fields.getByText('campo_codigo')).toBeInTheDocument()
    expect(fields.getByText('Texto (até 10 caracteres)')).toBeInTheDocument()
    expect(fields.getByText('Número decimal (2 casas)')).toBeInTheDocument()
    expect(fields.getAllByTestId('field-usage-count').map((node) => node.textContent)).toEqual(['Usado 1 vez no layout', 'Não usado no layout'])
    // Sem identificador interno no modo simples; o botão tem texto, não só ícone.
    expect(fields.queryByText(/id 1/)).toBeNull()
    const insert = fields.getByRole('button', { name: 'Inserir campo_extra no layout' })
    expect(insert).toHaveTextContent('Inserir')

    await user.click(insert)
    fireEvent.pointerDown(screen.getByTestId('design-paper'), { button: 0, clientX: 260, clientY: 140 })
    fireEvent.pointerUp(window, { clientX: 260, clientY: 140 })
    expect(fields.getAllByTestId('field-usage-count').map((node) => node.dataset.count)).toEqual(['1', '1'])
    const text = await exportText(user)
    expect(text).toContain(TABLE)
  })
})

describe('Cenário C: propriedades Simples e Avançado no mesmo documento', () => {
  it('Text: Simples e Avançado sincronizados, Desfazer/Refazer e exportação', async () => {
    const user = await open('edit')
    await user.click(control('Texto t_rotulo'))
    expect(screen.getByRole('button', { name: 'Simples' })).toHaveAttribute('aria-pressed', 'true')
    const simple = within(details().getByTestId('simple-properties'))
    for (const name of ['Conteúdo', 'Aparência', 'Layout']) expect(simple.getByRole('region', { name })).toBeInTheDocument()
    // Nomes comuns, nunca os nomes do SRD como rótulo principal.
    expect(simple.queryByText('font.height')).toBeNull()
    expect(simple.getByRole('textbox', { name: 'Tamanho do texto (pontos)' })).toHaveValue('10')

    await setText(user, 'Texto exibido', 'Rotulo novo')
    expect(control('Texto t_rotulo')).toHaveTextContent('Rotulo novo')
    await user.click(screen.getByRole('button', { name: 'Avançado' }))
    expect(details().getByRole('textbox', { name: 'Texto' })).toHaveValue('Rotulo novo')
    // Mesma seleção ao trocar de modo.
    expect(selected('Texto t_rotulo')).toBe(true)

    await setText(user, 'Largura', '90')
    await user.click(screen.getByRole('button', { name: 'Simples' }))
    expect(details().getByRole('textbox', { name: 'Largura' })).toHaveValue('90')
    await user.click(details().getByRole('checkbox', { name: 'Negrito' }))
    await setText(user, 'Tamanho do texto (pontos)', '12')
    expect(details().getByRole('checkbox', { name: 'Negrito' })).toBeChecked()

    const undo = screen.getByRole('button', { name: 'Desfazer' })
    await user.click(undo)
    expect(details().getByRole('textbox', { name: 'Tamanho do texto (pontos)' })).toHaveValue('10')
    await user.click(undo)
    expect(details().getByRole('checkbox', { name: 'Negrito' })).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    await user.click(screen.getByRole('button', { name: 'Avançado' }))
    expect(details().getByRole('textbox', { name: 'Peso (font.weight)' })).toHaveValue('700')

    const text = await exportText(user)
    expect(text).toContain('text="Rotulo novo"')
    expect(text).toContain('width="90"')
    expect(text).toContain('font.height="-12" font.weight="700" name=t_rotulo')
    expect(text).toContain(TABLE)
    await reopen(user, text)
    await user.click(control('Texto t_rotulo'))
    expect(details().getByRole('textbox', { name: 'Texto exibido' })).toHaveValue('Rotulo novo')
  })

  it('Column: informações do campo só para leitura; formato e cor pelo modo Simples', async () => {
    const user = await open('edit')
    await user.click(control('Coluna campo_codigo'))
    const info = within(details().getByRole('region', { name: 'Informações do campo' }))
    expect(info.getByText('campo_codigo')).toBeInTheDocument()
    expect(info.getByText('Texto (até 10 caracteres)')).toBeInTheDocument()
    expect(info.getByText(/a consulta e a definição dos campos não são alteradas/)).toBeInTheDocument()
    // id e nome nunca editáveis aqui.
    expect(details().queryByRole('textbox', { name: /^id$|Nome/ })).toBeNull()

    await setText(user, 'Formato de exibição', '@@@')
    fireEvent.change(details().getByLabelText('Cor do texto'), { target: { value: '#ff0000' } })
    await user.click(screen.getByRole('button', { name: 'Avançado' }))
    expect(details().getByRole('textbox', { name: 'Formato' })).toHaveValue('@@@')
    expect(details().getByRole('textbox', { name: 'Cor do texto/traço' })).toHaveValue('255')
    const text = await exportText(user)
    expect(text).toContain('color="255" x="20" y="30" height="16" width="80" format="@@@" name=campo_codigo')
    expect(text).toContain(TABLE)
  })

  it('Compute: a fórmula fica no modo Avançado; o Simples ajusta só a aparência', async () => {
    const user = await open('edit')
    await user.click(control('Compute c_total'))
    expect(details().getByText(/a fórmula não é executada aqui/)).toBeInTheDocument()
    expect(details().queryByRole('textbox', { name: 'Expressão' })).toBeNull()
    await user.selectOptions(details().getByRole('combobox', { name: 'Alinhamento' }), 'Centro')
    await user.click(screen.getByRole('button', { name: 'Avançado' }))
    expect(details().getByRole('textbox', { name: 'Expressão' })).toHaveValue('campo_codigo + 1')
    expect(details().getByRole('textbox', { name: 'Alinhamento' })).toHaveValue('2')
    const text = await exportText(user)
    expect(text).toContain('compute(band=detail alignment="2" expression="campo_codigo + 1"')
  })

  it('GroupBox: título pelo modo Simples, selecionado pela árvore', async () => {
    const user = await open('edit')
    await user.click(tree().getByRole('button', { name: 'Group box gb_dados' }))
    expect(selected('Group box gb_dados')).toBe(true)
    await setText(user, 'Título', 'Grupo A')
    await user.click(screen.getByRole('button', { name: 'Avançado' }))
    expect(details().getByRole('textbox', { name: 'Texto' })).toHaveValue('Grupo A')
    expect(await exportText(user)).toContain('groupbox(band=detail text="Grupo A"')
  })

  it('propriedade por condição fica só para leitura no Simples, com o caminho para o Avançado', async () => {
    const conditional = GROUPBOX_SRD.replace('text="Rotulo" border="0" color="0"', 'text="Rotulo" border="0" color="0~tif(1 = 1, 255, 0)"')
    const user = await open('edit', utf16(conditional, 'le'))
    await user.click(control('Texto t_rotulo'))
    expect(details().queryByLabelText('Cor do texto')).toBeNull()
    expect(details().getByText(/Depende de uma condição/)).toBeInTheDocument()
    await user.click(details().getAllByRole('button', { name: 'Ver no modo Avançado' })[0])
    expect(screen.getByRole('button', { name: 'Avançado' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('valores atípicos: código sem tradução bloqueado, cor do sistema e transparência pelo nome, aspas preservadas', async () => {
    const atypical = GROUPBOX_SRD.replace(
      'text(band=detail alignment="0" text="Rotulo" border="0" color="0" x="20" y="60" height="16" width="80" font.face="Arial" font.height="-10" font.weight="400"',
      'text(band=detail alignment="5" text="Rotulo" border="9" color="67108864" background.mode="1" background.color="553648127" x="20" y="60" height="16" width="80" font.face="Arial" font.height="-10" font.weight="500"',
    ).replace('font.height="-10" font.weight="400" name=t_cabecalho', 'font.height="12" font.weight="400" name=t_cabecalho')
    const user = await open('edit', utf16(atypical, 'le'))
    await user.click(control('Texto t_rotulo'))
    expect(details().getByText(/Código 5 sem tradução conhecida/)).toBeInTheDocument()
    expect(details().getByText(/Código 9 sem tradução conhecida/)).toBeInTheDocument()
    expect(details().queryByRole('combobox', { name: 'Alinhamento' })).toBeNull()
    const names = details().getAllByTestId('color-name').map((node) => node.textContent)
    expect(names[0]).toMatch(/^Face de botão/)
    expect(names[1]).toMatch(/^Transparente/)
    // Peso 500 não é negrito; nada muda sem ação do usuário.
    expect(details().getByRole('checkbox', { name: 'Negrito' })).not.toBeChecked()
    fireEvent.change(details().getByLabelText('Cor do texto'), { target: { value: '#000000' } })

    await user.click(control('Texto t_cabecalho'))
    // font.height positivo: unidade do DataWindow, mostrado e gravado como está.
    expect(details().getByRole('textbox', { name: 'Tamanho do texto' })).toHaveValue('12')
    expect(details().getByText('unidades do DataWindow')).toBeInTheDocument()

    const text = await exportText(user)
    expect(text).toContain('alignment="5" text="Rotulo" border="9" color="0" background.mode="1" background.color="553648127"')
    expect(text).toContain('font.weight="500" name=t_rotulo')
  })
})

describe('Cenário D: GroupBox não captura o clique dos controles de dentro', () => {
  it('interior seleciona o controle; borda e título selecionam o GroupBox; interior vazio limpa a seleção', async () => {
    await open('view')
    const group = control('Group box gb_dados')
    // Column em 20–100 × 30–46 da banda detail (y de tela = 30 + y).
    pressAt(group, 60, 68)
    expect(selected('Coluna campo_codigo')).toBe(true)
    expect(selected('Group box gb_dados')).toBe(false)
    pressAt(group, 60, 98)
    expect(selected('Texto t_rotulo')).toBe(true)
    // Borda esquerda (x = 10) e faixa do título (topo).
    pressAt(group, 12, 100)
    expect(selected('Group box gb_dados')).toBe(true)
    pressAt(group, 60, 30)
    expect(selected('Coluna campo_codigo')).toBe(false)
    pressAt(group, 150, 45)
    expect(selected('Group box gb_dados')).toBe(true)
    // Interior sem controle: o clique segue para o fundo.
    pressAt(group, 150, 120)
    expect(selected('Group box gb_dados')).toBe(false)
    expect(selected('Coluna campo_codigo')).toBe(false)
  })

  it('Ctrl + clique no interior acrescenta o controle de dentro; arrastar no interior vazio seleciona por área', async () => {
    await open('view')
    const group = control('Group box gb_dados')
    pressAt(group, 60, 68)
    fireEvent.pointerDown(group, { button: 0, clientX: 60, clientY: 98, ctrlKey: true })
    fireEvent.pointerUp(window, { clientX: 60, clientY: 98 })
    fireEvent.click(group, { clientX: 60, clientY: 98, ctrlKey: true, detail: 1 })
    expect(selected('Coluna campo_codigo')).toBe(true)
    expect(selected('Texto t_rotulo')).toBe(true)
    expect(selected('Group box gb_dados')).toBe(false)

    pressAt(group, 150, 120)
    expect(selected('Coluna campo_codigo')).toBe(false)
    // Seleção por área começando no interior vazio (150, 120) até (25, 50).
    fireEvent.pointerDown(group, { button: 0, clientX: 150, clientY: 120 })
    fireEvent.pointerMove(window, { clientX: 25, clientY: 50 })
    fireEvent.pointerUp(window, { clientX: 25, clientY: 50 })
    fireEvent.click(group, { clientX: 25, clientY: 50, detail: 1 })
    expect(selected('Coluna campo_codigo')).toBe(true)
    expect(selected('Texto t_rotulo')).toBe(true)
    expect(selected('Compute c_total')).toBe(false)
    // O desvio pendente foi descartado: Enter no GroupBox continua selecionando.
    fireEvent.keyDown(group, { key: 'Enter' })
    expect(selected('Group box gb_dados')).toBe(true)
  })

  it('o controle escolhido sobe para cima do GroupBox e o clique vai ao ancestral comum: a seleção fica', async () => {
    // No navegador, a Column selecionada ganha z-[1] entre o pointerdown (no GroupBox) e o
    // pointerup (já sobre a Column): o click é entregue à folha, ancestral comum dos dois.
    await open('view')
    const group = control('Group box gb_dados')
    fireEvent.pointerDown(group, { button: 0, clientX: 60, clientY: 68 })
    fireEvent.pointerUp(window, { clientX: 60, clientY: 68 })
    fireEvent.click(screen.getByTestId('design-paper'), { clientX: 60, clientY: 68, detail: 1 })
    expect(selected('Coluna campo_codigo')).toBe(true)
    // Um clique de verdade no fundo, depois, continua limpando a seleção.
    fireEvent.pointerDown(screen.getByTestId('design-paper'), { button: 0, clientX: 500, clientY: 160 })
    fireEvent.pointerUp(window, { clientX: 500, clientY: 160 })
    fireEvent.click(screen.getByTestId('design-paper'), { clientX: 500, clientY: 160, detail: 1 })
    expect(selected('Coluna campo_codigo')).toBe(false)
  })

  it('pelo teclado o GroupBox continua selecionável', async () => {
    await open('view')
    fireEvent.keyDown(control('Group box gb_dados'), { key: 'Enter' })
    expect(selected('Group box gb_dados')).toBe(true)
  })

  it('no modo Editar, arrastar dentro do GroupBox move o controle de dentro, não o GroupBox', async () => {
    const user = await open('edit')
    const group = control('Group box gb_dados')
    fireEvent.pointerDown(group, { button: 0, clientX: 60, clientY: 98 })
    fireEvent.pointerMove(window, { clientX: 70, clientY: 98 })
    fireEvent.pointerUp(window, { clientX: 70, clientY: 98 })
    expect(selected('Texto t_rotulo')).toBe(true)
    const text = await exportText(user)
    expect(text).toContain('x="30" y="60" height="16" width="80" font.face="Arial" font.height="-10" font.weight="400" name=t_rotulo')
    expect(text).toContain('x="10" y="10" height="100" width="200" name=gb_dados')
  })

  it('criar um Text dentro do GroupBox: vai para a banda detail e pode ser manipulado', async () => {
    const user = await open('edit')
    await user.click(screen.getByRole('button', { name: 'Criar Text' }))
    const group = control('Group box gb_dados')
    fireEvent.pointerDown(group, { button: 0, clientX: 120, clientY: 120 })
    fireEvent.pointerUp(window, { clientX: 120, clientY: 120 })
    const created = canvas().getAllByRole('button').find((node) => node.getAttribute('aria-pressed') === 'true')!
    expect(created).toBeDefined()
    expect(created.getAttribute('aria-label')).not.toBe('Group box gb_dados')
    await setText(user, 'Largura', '50')
    const text = await exportText(user)
    const line = text.split('\r\n').find((item) => item.startsWith('text(band=detail') && item.includes('x="120" y="90"'))
    expect(line).toBeDefined()
    expect(line).toContain('width="50"')
  })
})

describe('Cenário E: versão Beta', () => {
  it('mostra a versão ao lado do nome e o "Sobre esta versão" com build, notas e limitações', async () => {
    const user = userEvent.setup()
    render(<SrdReaderLabPage />)
    const badge = screen.getByTestId('beta-version')
    expect(badge).toHaveTextContent(`Beta ${BETA_VERSION}`)
    await user.click(badge)
    const dialog = within(screen.getByRole('dialog', { name: 'Sobre esta versão' }))
    expect(dialog.getByText(BETA_VERSION)).toBeInTheDocument()
    expect(dialog.getByText(/^([0-9a-f]{7}|não identificado)$/)).toBeInTheDocument()
    expect(dialog.getByText(/não é a versão publicada|GitHub Actions/)).toBeInTheDocument()
    expect(dialog.getByRole('region', { name: 'Novidades desta versão' })).toHaveTextContent(RELEASE_NOTES!.sections[0].items[0])
    expect(dialog.getByRole('region', { name: 'Limitações conhecidas' })).toBeInTheDocument()
  })
})
