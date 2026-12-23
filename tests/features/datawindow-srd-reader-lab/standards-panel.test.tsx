import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { utf16 } from './fixtures'
import { STANDARDS_SRD, TEST_PROFILE_INPUT } from './standards/fixtures'

/**
 * Aba "Padrões" (Beta 0.1.0-beta.5), de ponta a ponta na interface: análise sem alterar o
 * documento, perfil carregado localmente, "Aplicar padrão à Column" pelo menu contextual, prévia,
 * aplicação numa operação, desfazer/refazer, exportação e reimportação, e Column nova com padrão.
 * SRD e perfil fictícios. Em `units=1` (pixels), coordenadas de tela = valores nativos no jsdom.
 */

const SRD = STANDARDS_SRD.replace('datawindow(units=0 ', 'datawindow(units=1 ')

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const panel = () => within(document.querySelector<HTMLElement>('[data-standards-panel]')!)
const card = (name: string) => within(document.querySelector<HTMLElement>(`[data-standards-column="${name}"]`)!)
const changesTab = () => details().getByRole('tab', { name: /Alterações/ })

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
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  Element.prototype.scrollIntoView = vi.fn()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

type User = ReturnType<typeof userEvent.setup>

async function open(detail: 'simple' | 'advanced' = 'simple') {
  const user = userEvent.setup()
  render(<SrdReaderLabPage initialMode="edit" initialDetail={detail} />)
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf16(SRD, 'le')], 'd_padroes_ficticio.srd'))
  await screen.findByRole('region', { name: 'Visualização do DataWindow' })
  return user
}

async function loadProfile(user: User) {
  await user.click(details().getByRole('tab', { name: 'Padrões' }))
  await user.upload(screen.getByLabelText('Arquivo de perfil de padrões'), new File([JSON.stringify(TEST_PROFILE_INPUT)], 'perfil.json', { type: 'application/json' }))
  await waitFor(() => expect(panel().getByText('Perfil sintético de teste')).toBeInTheDocument())
}

async function exportText(user: User): Promise<string> {
  await user.click(screen.getByRole('button', { name: 'Exportar .srd' }))
  const dialog = within(await screen.findByRole('dialog'))
  await user.click(dialog.getByRole('button', { name: 'Baixar arquivo' }))
  const decoded = decodeSrdBytes(new Uint8Array(await blobs.at(-1)!.arrayBuffer()))
  if (!decoded.ok) throw new Error('decodificação')
  return decoded.text
}

describe('Aba Padrões', () => {
  it('Cenário A: analisa com o perfil de demonstração sem alterar o documento', async () => {
    const user = await open()
    await user.click(details().getByRole('tab', { name: 'Padrões' }))
    expect(panel().getByText('Perfil de demonstração (fictício)')).toBeInTheDocument()
    const summary = within(panel().getByRole('region', { name: 'Resumo da conformidade' }))
    expect(summary.getByText('Columns analisadas').nextElementSibling).toHaveTextContent('7')
    expect(summary.getByText(/Percentual não calculado/)).toBeInTheDocument()
    expect(changesTab()).toHaveTextContent('Alterações (0)')
  })

  it('recusa um perfil inválido sem repetir o conteúdo', async () => {
    const user = await open()
    await user.click(details().getByRole('tab', { name: 'Padrões' }))
    await user.upload(screen.getByLabelText('Arquivo de perfil de padrões'), new File(['{"format":"x","segredo":1}'], 'perfil.json', { type: 'application/json' }))
    const alert = await panel().findByRole('alert')
    expect(alert).toHaveTextContent(/Perfil recusado: perfil: campo "format"/)
    expect(alert.textContent).not.toContain('segredo')
  })

  it('Cenário B: menu contextual, informações do campo, prévia, uma operação, desfazer, refazer, exportar e reimportar', async () => {
    const user = await open()
    await loadProfile(user)
    fireEvent.contextMenu(canvas().getByRole('button', { name: 'Coluna descricao' }), { button: 2, clientX: 20, clientY: 100 })
    await user.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: /Aplicar padrão à Column/ }))
    expect(panel().getByText(/Somente a Column/)).toBeInTheDocument()
    const form = within(card('descricao').getByRole('group', { name: 'Informações do campo descricao' }))
    await user.selectOptions(form.getByLabelText('Tipo de campo (classificação)'), 'string')
    await user.selectOptions(form.getByLabelText(/Aceita nulo/), 'not-null')
    await user.type(form.getByLabelText('Descrição amigável (TAG)'), 'Descricao do item')
    await user.selectOptions(form.getByLabelText('Regra de validação'), 'com-conteudo')
    await user.selectOptions(form.getByLabelText('Modelo de mensagem'), 'invalido')

    await user.click(panel().getByRole('button', { name: /Selecionar seguras/ }))
    await user.click(panel().getByRole('button', { name: /Revisar e aplicar \((\d+)\)/ }))
    const dialog = within(await screen.findByRole('dialog'))
    expect(dialog.getByText('Revisar antes de aplicar')).toBeInTheDocument()
    expect(dialog.getAllByText('descricao').length).toBeGreaterThan(5)
    await user.click(dialog.getByRole('button', { name: /^Aplicar \d+ alterações$/ }))
    expect(await panel().findByRole('status')).toHaveTextContent(/numa única operação/)
    expect(changesTab()).not.toHaveTextContent('Alterações (0)')

    // Um único Ctrl+Z desfaz toda a adequação; refazer volta tudo.
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(changesTab()).toHaveTextContent('Alterações (0)')
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    expect(changesTab()).not.toHaveTextContent('Alterações (0)')

    const text = await exportText(user)
    const line = text.split('\r\n').find((row) => row.startsWith('column(') && row.includes('name=descricao '))!
    expect(line).toContain('edit.limit=30')
    expect(line).toContain('edit.case=lower')
    expect(line).toContain('background.color="222"')
    expect(line).toContain('tag="Descricao do item"')
    expect(line).toContain('edit.focusrectangle=yes')
    expect(line).toContain('edit.required=yes')
    expect(text).toContain('dbname="tabela_ficticia.descricao" validation="len(gettext()) > 0" validationmsg="\'Descricao do item não é um valor aceito\'" )')

    // Reimportação: o arquivo exportado abre e a análise da Column não aponta divergências.
    await user.upload(screen.getByLabelText('Arquivo SRD'), new File([text], 'd_padroes_ficticio_editado.srd'))
    await screen.findByRole('region', { name: 'Visualização do DataWindow' })
    await loadProfile(user)
    expect(card('descricao').queryAllByText('Divergente')).toHaveLength(0)
  })

  it('Cenário de criação: Nova Column com padrão nasce configurada numa única operação', async () => {
    const user = await open()
    await loadProfile(user)
    const section = within(panel().getByRole('region', { name: 'Nova Column com padrão' }))
    await user.selectOptions(section.getByLabelText('Campo da fonte de dados'), '3')
    const form = within(section.getByRole('group', { name: 'Informações do campo ativo' }))
    await user.selectOptions(form.getByLabelText('Tipo de campo (classificação)'), 'yes-no')
    await user.type(form.getByLabelText('Valor gravado quando marcado'), 'S')
    await user.type(form.getByLabelText('Valor gravado quando desmarcado'), 'N')
    await user.selectOptions(form.getByLabelText('Estado inicial (Initial)'), 'N')
    await user.click(section.getByRole('button', { name: 'Escolher posição no desenho' }))
    fireEvent.pointerDown(screen.getByTestId('design-paper'), { button: 0, clientX: 700, clientY: 400 })
    fireEvent.pointerUp(window, { clientX: 700, clientY: 400 })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Desfazer' })).toHaveAccessibleDescription(/Inserir Column ativo com padrão/))
    const text = await exportText(user)
    const created = text.split('\r\n').find((row) => row.startsWith('column(') && row.includes('name=ativo_1 '))!
    expect(created).toContain('checkbox.on="S" checkbox.off="N"')
    expect(created).toContain('checkbox.scale=yes')
    expect(created).not.toMatch(/edit\./)
    expect(text).toContain('dbname="tabela_ficticia.ativo" initial="N" )')
    // A Column original do campo continua como estava.
    expect(text).toContain('name=ativo visible="1" edit.limit=1')
  })
  it('aplicação individual e "Ignorar" na lista de recomendações', async () => {
    const user = await open()
    await loadProfile(user)
    await user.click(panel().getByRole('button', { name: 'Aplicar Cor de fundo do DataWindow em DataWindow' }))
    const dialog = within(await screen.findByRole('dialog'))
    await user.click(dialog.getByRole('button', { name: 'Aplicar 1 alteração' }))
    expect(changesTab()).toHaveTextContent('Alterações (1)')
    expect(screen.getByRole('button', { name: 'Desfazer' })).toHaveAccessibleDescription(/Aplicar padrões \(1 alteração\)/)
    await user.selectOptions(panel().getByLabelText(/Estilo do DataWindow/), 'freeform')
    await user.click(panel().getByRole('button', { name: 'Ignorar Borda em descricao_t' }))
    expect(panel().getByRole('checkbox', { name: 'Selecionar Borda de descricao_t' })).toBeDisabled()
    await user.click(panel().getByRole('button', { name: 'Considerar Borda em descricao_t' }))
    expect(panel().getByRole('checkbox', { name: 'Selecionar Borda de descricao_t' })).toBeEnabled()
  })
})
