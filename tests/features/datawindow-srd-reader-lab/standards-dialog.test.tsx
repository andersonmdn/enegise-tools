import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { utf16 } from './fixtures'
import { STANDARDS_SRD, TEST_PROFILE_INPUT } from './standards/fixtures'

/**
 * Janela "Padrões de DataWindow" (Beta 0.1.0-beta.5; janela ampla desde a 0.1.0-beta.6), de ponta a ponta na
 * interface: análise sem alterar o documento, perfil carregado localmente, lista de Columns com
 * busca e filtros, detalhes da Column, "Aplicar padrão à Column" pelo menu contextual, prévia,
 * aplicação numa operação, desfazer/refazer, exportação e reimportação, Column nova com padrão, e
 * fechar e reabrir sem perder o estado. SRD e perfil fictícios. Em `units=1` (pixels), coordenadas
 * de tela = valores nativos no jsdom.
 */

const SRD = STANDARDS_SRD.replace('datawindow(units=0 ', 'datawindow(units=1 ')

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const panel = () => within(screen.getByRole('dialog', { name: 'Padrões de DataWindow' }))
const card = (name: string) => within(document.querySelector<HTMLElement>(`[data-standards-column="${name}"]`)!)
const list = () => within(panel().getByRole('table', { name: 'Columns analisadas' }))
/** "Mais" (modo Simples) traz os contadores de Alterações e Diagnósticos no nome acessível. */
const more = () => details().getByRole('button', { name: /^Mais/ })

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

async function openStandards(user: User) {
  await user.click(details().getByRole('button', { name: 'Padrões' }))
  await screen.findByRole('dialog', { name: 'Padrões de DataWindow' })
}

async function closeStandards(user: User) {
  await user.click(panel().getByRole('button', { name: 'Fechar Padrões' }))
  await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Padrões de DataWindow' })).toBeNull())
}

async function loadProfile(user: User) {
  await openStandards(user)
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

async function confirmPreview(user: User, name: RegExp | string) {
  const dialog = within(await screen.findByRole('dialog', { name: 'Aplicar padrões' }))
  expect(dialog.getByText('Revisar antes de aplicar')).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name }))
}

describe('Janela de Padrões', () => {
  it('Cenário A: abre em janela ampla e analisa com o perfil de demonstração sem alterar o documento', async () => {
    const user = await open()
    await openStandards(user)
    expect(panel().getByText('Perfil de demonstração (fictício)')).toBeInTheDocument()
    expect(panel().getByText('d_padroes_ficticio.srd')).toBeInTheDocument()
    expect(panel().getByTestId('standards-analysis-state')).toHaveTextContent('Análise atualizada: 7 Columns')
    const summary = within(panel().getByRole('region', { name: 'Resumo da conformidade' }))
    expect(summary.getByTestId('standards-columns')).toHaveTextContent('7')
    // Os cinco estados, cada um com o seu contador.
    for (const label of ['Conforme', 'Divergente', 'Requer informação', 'Não verificável', 'Não aplicável']) {
      expect(summary.getByRole('button', { name: new RegExp(`^${label} \\d+$`) })).toBeInTheDocument()
    }
    expect(summary.getByText(/Percentual não calculado/)).toBeInTheDocument()
    // Todas as Columns na lista (o perfil de demonstração não tem regras gerais neste documento).
    expect(document.querySelectorAll('[data-standards-row^="column:"]')).toHaveLength(7)
    expect(panel().getByText('7 de 7 Columns')).toBeInTheDocument()
    await closeStandards(user)
    expect(more()).toHaveAccessibleName(/Alterações \(0\)/)
  })

  it('recusa um perfil inválido sem repetir o conteúdo', async () => {
    const user = await open()
    await openStandards(user)
    await user.upload(screen.getByLabelText('Arquivo de perfil de padrões'), new File(['{"format":"x","segredo":1}'], 'perfil.json', { type: 'application/json' }))
    const alert = await panel().findByRole('alert')
    expect(alert).toHaveTextContent(/Perfil recusado: perfil: campo "format"/)
    expect(alert.textContent).not.toContain('segredo')
  })

  it('o menu Perfil exporta o perfil ativo e volta à demonstração', async () => {
    const user = await open()
    await loadProfile(user)
    await user.click(panel().getByRole('button', { name: 'Perfil' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Exportar perfil' }))
    expect(JSON.parse(await blobs.at(-1)!.text()).name).toBe('Perfil sintético de teste')
    await user.click(panel().getByRole('button', { name: 'Perfil' }))
    expect(screen.getByRole('menuitem', { name: 'Carregar perfil (JSON)' })).toBeInTheDocument()
    await user.click(screen.getByRole('menuitem', { name: 'Usar demonstração' }))
    expect(panel().getByText('Perfil de demonstração (fictício)')).toBeInTheDocument()
  })

  it('Cenário B: menu contextual, informações do campo, prévia, uma operação, desfazer, refazer, exportar e reimportar', async () => {
    const user = await open()
    await loadProfile(user)
    await closeStandards(user)
    fireEvent.contextMenu(canvas().getByRole('button', { name: 'Coluna descricao' }), { button: 2, clientX: 20, clientY: 100 })
    await user.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: /Aplicar padrão à Column/ }))
    await screen.findByRole('dialog', { name: 'Padrões de DataWindow' })
    expect(panel().getByText(/Somente a Column/)).toBeInTheDocument()
    expect(panel().getByTestId('standards-analysis-state')).toHaveTextContent('Análise só da Column descricao')
    const form = within(card('descricao').getByRole('group', { name: 'Informações do campo descricao' }))
    await user.selectOptions(form.getByLabelText('Tipo de campo (classificação)'), 'string')
    await user.selectOptions(form.getByLabelText(/Aceita nulo/), 'not-null')
    await user.type(form.getByLabelText('Descrição amigável (TAG)'), 'Descricao do item')
    await user.selectOptions(form.getByLabelText('Regra de validação'), 'com-conteudo')
    await user.selectOptions(form.getByLabelText('Modelo de mensagem'), 'invalido')

    await user.click(panel().getByRole('button', { name: /Selecionar seguras/ }))
    await user.click(panel().getByRole('button', { name: /Revisar e aplicar \((\d+)\)/ }))
    const preview = within(await screen.findByRole('dialog', { name: 'Aplicar padrões' }))
    expect(preview.getAllByText('descricao').length).toBeGreaterThan(5)
    await user.click(preview.getByRole('button', { name: /^Aplicar \d+ alterações$/ }))
    expect(await panel().findByRole('status')).toHaveTextContent(/numa única operação/)

    // Desfazer e Refazer também na janela: um único passo desfaz toda a adequação.
    await user.click(panel().getByRole('button', { name: 'Desfazer' }))
    await closeStandards(user)
    expect(more()).toHaveAccessibleName(/Alterações \(0\)/)
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    expect(more()).not.toHaveAccessibleName(/Alterações \(0\)/)
    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(more()).toHaveAccessibleName(/Alterações \(0\)/)
    await user.click(screen.getByRole('button', { name: 'Refazer' }))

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
    await user.click(list().getByRole('button', { name: 'Detalhes de descricao' }))
    expect(card('descricao').queryAllByText('Divergente')).toHaveLength(0)
    // Fluxo longo de ponta a ponta (duas aberturas de arquivo e uma exportação).
  }, 20_000)

  it('Cenário de criação: Nova Column com padrão nasce configurada numa única operação', async () => {
    const user = await open()
    await loadProfile(user)
    await user.click(panel().getByRole('button', { name: 'Nova Column com padrão' }))
    const section = within(panel().getByRole('region', { name: 'Nova Column com padrão' }))
    await user.selectOptions(section.getByLabelText('Campo da fonte de dados'), '3')
    const form = within(section.getByRole('group', { name: 'Informações do campo ativo' }))
    await user.selectOptions(form.getByLabelText('Tipo de campo (classificação)'), 'yes-no')
    await user.type(form.getByLabelText('Valor gravado quando marcado'), 'S')
    await user.type(form.getByLabelText('Valor gravado quando desmarcado'), 'N')
    await user.selectOptions(form.getByLabelText('Estado inicial (Initial)'), 'N')
    // A janela sai da frente para a posição ser escolhida no desenho.
    await user.click(section.getByRole('button', { name: 'Escolher posição no desenho' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Padrões de DataWindow' })).toBeNull())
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

  it('aplicação individual e "Ignorar" nos detalhes; a janela reabre como estava', async () => {
    const user = await open()
    await loadProfile(user)
    // Primeiro item em detalhe: as regras do DataWindow e dos Texts.
    await user.click(panel().getByRole('button', { name: 'Aplicar Cor de fundo do DataWindow em DataWindow' }))
    await confirmPreview(user, 'Aplicar 1 alteração')
    expect(await panel().findByRole('status')).toHaveTextContent('1 alteração aplicada')
    await closeStandards(user)
    expect(more()).toHaveAccessibleName(/Alterações \(1\)/)
    expect(screen.getByRole('button', { name: 'Desfazer' })).toHaveAccessibleDescription(/Aplicar padrões \(1 alteração\)/)
    await openStandards(user)
    await user.selectOptions(panel().getByLabelText(/Estilo do DataWindow/), 'freeform')
    await user.click(panel().getByRole('button', { name: 'Ignorar Borda em descricao_t' }))
    expect(panel().getByRole('checkbox', { name: 'Selecionar Borda de descricao_t' })).toBeDisabled()
    await user.click(panel().getByRole('button', { name: 'Considerar Borda em descricao_t' }))
    expect(panel().getByRole('checkbox', { name: 'Selecionar Borda de descricao_t' })).toBeEnabled()
  })

  it('busca, filtros por situação e por aplicação segura, e aplicação por Column a partir da lista', async () => {
    const user = await open()
    await loadProfile(user)
    await user.type(panel().getByRole('searchbox', { name: 'Buscar Column' }), 'descr')
    expect(list().getAllByRole('button', { name: /^Detalhes de / }).map((button) => button.textContent)).toEqual(['descricao'])
    await user.clear(panel().getByRole('searchbox', { name: 'Buscar Column' }))

    await user.click(panel().getByRole('button', { name: /^Divergente \d+$/ }))
    expect(panel().getByRole('button', { name: /^Divergente \d+$/ })).toHaveAttribute('aria-pressed', 'true')
    const rows = list().getAllByRole('row').slice(1)
    expect(rows.length).toBeGreaterThan(0)
    for (const row of rows) expect(within(row).getByText('Divergente')).toBeInTheDocument()
    await user.click(panel().getByRole('button', { name: 'Limpar filtros' }))
    expect(panel().getByText('7 de 7 Columns')).toBeInTheDocument()

    // Filtros complementares ficam num controle secundário.
    expect(panel().queryByLabelText('Só com aplicação automática segura')).toBeNull()
    await user.click(panel().getByRole('button', { name: 'Filtros' }))
    await user.click(panel().getByLabelText('Só com aplicação automática segura'))
    const applyButtons = list().getAllByRole('button', { name: /^Aplicar padrão a / })
    expect(applyButtons.length).toBe(list().getAllByRole('row').length - 1)
    await user.click(applyButtons[0])
    await confirmPreview(user, /^Aplicar \d+ alteraç(ão|ões)$/)
    expect(await panel().findByRole('status')).toHaveTextContent(/numa única operação/)
  })

  it('fechar e reabrir preserva marcações, busca e item em detalhe; Esc fecha sem perder', async () => {
    const user = await open()
    await loadProfile(user)
    await user.click(panel().getByRole('button', { name: /Selecionar seguras/ }))
    const review = panel().getByRole('button', { name: /Revisar e aplicar/ })
    const label = review.textContent
    expect(label).not.toContain('(0)')
    await user.click(list().getByRole('button', { name: 'Detalhes de descricao' }))
    await user.type(panel().getByRole('searchbox', { name: 'Buscar Column' }), 'desc')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Padrões de DataWindow' })).toBeNull())
    await openStandards(user)
    expect(panel().getByText('Perfil sintético de teste')).toBeInTheDocument()
    expect(panel().getByRole('searchbox', { name: 'Buscar Column' })).toHaveValue('desc')
    expect(panel().getByRole('button', { name: /Revisar e aplicar/ }).textContent).toBe(label)
    expect(card('descricao').getByRole('group', { name: 'Informações do campo descricao' })).toBeInTheDocument()
  })

  it('Simples e Avançado na janela mudam o mesmo nível de detalhe da lateral', async () => {
    const user = await open()
    await loadProfile(user)
    await user.click(list().getByRole('button', { name: 'Detalhes de descricao' }))
    expect(card('descricao').queryByText('background.color')).toBeNull()
    await user.click(panel().getByRole('button', { name: 'Avançado' }))
    expect(card('descricao').getAllByText('background.color').length).toBeGreaterThan(0)
    await closeStandards(user)
    expect(details().getByRole('button', { name: 'Avançado' })).toHaveAttribute('aria-pressed', 'true')
    // No Avançado, as abas técnicas aparecem direto, sem o "Mais".
    expect(details().queryByRole('button', { name: /^Mais/ })).toBeNull()
    expect(details().getByRole('tab', { name: 'Alterações (0)' })).toBeInTheDocument()
  })

  it('marcações usadas numa aplicação não voltam ao desfazer', async () => {
    const user = await open()
    await loadProfile(user)
    await user.click(panel().getByRole('button', { name: /Selecionar seguras/ }))
    expect(panel().getByRole('button', { name: /Revisar e aplicar/ })).toBeEnabled()
    await user.click(panel().getByRole('button', { name: /Revisar e aplicar/ }))
    await confirmPreview(user, /^Aplicar \d+ alteraç(ão|ões)$/)
    await user.click(panel().getByRole('button', { name: 'Desfazer' }))
    expect(panel().getByRole('button', { name: /Revisar e aplicar \(0\)/ })).toBeDisabled()
  })

  it('reabrir não repete o aviso da última aplicação', async () => {
    const user = await open()
    await loadProfile(user)
    await user.click(panel().getByRole('button', { name: 'Aplicar Cor de fundo do DataWindow em DataWindow' }))
    await confirmPreview(user, 'Aplicar 1 alteração')
    expect(await panel().findByRole('status')).toHaveTextContent('1 alteração aplicada')
    await closeStandards(user)
    await openStandards(user)
    expect(panel().getByRole('status').textContent).toBe('')
  })
})
