import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { BETA_VERSION } from '@/features/datawindow-srd-reader-lab/components/beta'
import { INVALID_SRD, LAB_SRD, SECRET, SMALL_SRD, utf16, utf8 } from './fixtures'

function srdFile(bytes: Uint8Array, name = 'd_lab_ficticio.srd'): File {
  return new File([bytes], name)
}

async function openFile(file: File, user = userEvent.setup()) {
  await user.upload(screen.getByLabelText('Arquivo SRD'), file)
  return user
}

const tree = () => within(screen.getByRole('navigation', { name: 'Estrutura do DataWindow' }))
const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))

describe('Leitor de SRD (laboratório): estados', () => {
  it('começa sem arquivo, explicando como abrir, com a identificação Beta e o aviso de processamento local', () => {
    render(<SrdReaderLabPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'DataWindow Editor' })).toBeInTheDocument()
    expect(screen.getByTestId('beta-version')).toHaveTextContent(`Beta ${BETA_VERSION}`)
    expect(screen.getByText(/Beta · versão/)).toBeInTheDocument()
    expect(screen.getByText('Nenhum arquivo aberto')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Veja um DataWindow sem abrir o PowerBuilder/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Selecionar arquivo .srd' })).toBeInTheDocument()
    const privacy = within(screen.getByRole('region', { name: 'Privacidade' }))
    expect(privacy.getByText(/não é privada nem exige login/)).toBeInTheDocument()
    expect(privacy.getByText(/a importação não envia o conteúdo/)).toBeInTheDocument()
    expect(privacy.getByText(/Extensões instaladas no navegador/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeDisabled()
    expect(screen.getByLabelText('Arquivo SRD')).toHaveAttribute('accept', '.srd')
  })

  it('abre o arquivo escolhido e mostra o documento real, não dados de exemplo', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    await openFile(srdFile(utf16(LAB_SRD, 'le')))

    expect(await screen.findByText('Documento carregado com limitações')).toBeInTheDocument()
    expect(screen.getByText('d_lab_ficticio.srd')).toBeInTheDocument()
    expect(tree().getByRole('button', { name: 'Texto t_nome' })).toBeInTheDocument()
    expect(tree().getByRole('button', { name: 'Header do grupo 1' })).toBeInTheDocument()
    expect(tree().getByRole('button', { name: /Coluna da tabela SEGREDO_NOME/ })).toBeInTheDocument()
    expect(canvas().getByRole('button', { name: 'Texto t_nome' })).toHaveTextContent('SEGREDO_ROTULO')
    expect(canvas().getByRole('button', { name: 'report r_sub (não representado)' })).toBeInTheDocument()
    // Sem posição literal, não há desenho; a árvore marca o motivo.
    expect(canvas().queryByRole('button', { name: 'Texto t_dinamico' })).toBeNull()
    expect(within(tree().getByRole('button', { name: /Texto t_dinamico/ })).getByText('não desenhado')).toBeInTheDocument()
  })

  it('seleciona pelo desenho e mostra as propriedades', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await openFile(srdFile(utf8(LAB_SRD)))
    await user.click(await canvas().findByRole('button', { name: 'Texto t_nome' }))

    const panel = details()
    expect(panel.getByRole('heading', { name: 'Texto t_nome' })).toBeInTheDocument()
    expect(panel.getByText('Desenhado na visualização')).toBeInTheDocument()
    const row = (name: string) => panel.getByRole('rowheader', { name }).closest('tr')!
    expect(row('text')).toHaveTextContent('SEGREDO_ROTULO')
    expect(row('x')).toHaveTextContent('10inteiro')
    expect(canvas().getByRole('button', { name: 'Texto t_nome' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('seleciona pela árvore e explica propriedade não interpretada', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await openFile(srdFile(utf8(LAB_SRD)))
    await user.click(await tree().findByRole('button', { name: /Texto t_dinamico/ }))

    const panel = details()
    expect(panel.getByText('Não desenhado: x definido por expressão')).toBeInTheDocument()
    expect(panel.getByText('não interpretado (expressão (não avaliada))')).toBeInTheDocument()
  })

  it('liga a coluna à fonte de dados', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await openFile(srdFile(utf8(LAB_SRD)))
    await user.click(await canvas().findByRole('button', { name: 'Coluna SEGREDO_NOME' }))
    expect(within(details().getByRole('region', { name: 'Campo de dados' })).getByText('char(20)')).toBeInTheDocument()
    await user.click(details().getByRole('button', { name: 'Ver definição' }))
    expect(details().getByRole('heading', { name: 'Coluna da tabela SEGREDO_NOME' })).toBeInTheDocument()
  })

  it('mostra os diagnósticos por categoria e leva ao elemento', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await openFile(srdFile(utf8(LAB_SRD)))
    await user.click(await details().findByRole('tab', { name: /Diagnósticos/ }))

    const visual = within(details().getByRole('region', { name: 'Limitação da visualização' }))
    expect(details().getByRole('region', { name: 'Limitação da ferramenta' })).toBeInTheDocument()
    expect(details().queryByRole('region', { name: 'Erro de sintaxe' })).toBeNull()
    const item = visual.getByText(/report\(\.\.\.\) reconhecido pelo parser/).closest('li')!
    await user.click(within(item).getByRole('button', { name: 'Mostrar elemento' }))
    expect(details().getByRole('heading', { name: 'report r_sub' })).toBeInTheDocument()
  })

  it('mostra codificação, BOM e quebras de linha do arquivo', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await openFile(srdFile(utf16(LAB_SRD, 'be')))
    await user.click(await details().findByRole('tab', { name: 'Arquivo' }))
    expect(details().getByText('UTF-16 BE')).toBeInTheDocument()
    expect(details().getByText('presente')).toBeInTheDocument()
    expect(details().getByText(/^CRLF \(CRLF: 23\)$/)).toBeInTheDocument()
  })

  it('fechar descarta o documento e volta ao início', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await openFile(srdFile(utf8(LAB_SRD)))
    await screen.findByText('Documento carregado com limitações')
    await user.click(screen.getByRole('button', { name: 'Fechar' }))

    expect(screen.getByText('Nenhum arquivo aberto')).toBeInTheDocument()
    expect(screen.queryByText(/SEGREDO_/)).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Estrutura do DataWindow' })).toBeNull()
  })

  it('abrir outro arquivo substitui documento, seleção e diagnósticos', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await openFile(srdFile(utf8(LAB_SRD)))
    await user.click(await canvas().findByRole('button', { name: 'Texto t_nome' }))
    await openFile(srdFile(utf8(SMALL_SRD), 'd_outro.srd'), user)

    expect(await tree().findByRole('button', { name: 'Texto t_outro' })).toBeInTheDocument()
    expect(screen.getByText('d_outro.srd')).toBeInTheDocument()
    expect(screen.queryByText(/SEGREDO_/)).toBeNull()
    expect(screen.getByText('Selecione um elemento na estrutura ou na visualização.')).toBeInTheDocument()
    expect(screen.getByText('Documento carregado')).toBeInTheDocument()
  })
})

describe('Leitor de SRD (laboratório): nenhuma instrução fica fora da árvore', () => {
  it('banda repetida aparece numa seção própria', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    await openFile(srdFile(utf8('detail(height=10 )\ndetail(height=20 )')))
    await screen.findByRole('navigation', { name: 'Estrutura do DataWindow' })
    expect(tree().getByRole('heading', { name: 'Instruções sem lugar na estrutura' })).toBeInTheDocument()
    expect(tree().getAllByRole('button', { name: /detail/i })).toHaveLength(2)
  })
})

describe('Leitor de SRD (laboratório): leitura demorada', () => {
  /** Arquivo cuja leitura só termina quando o teste manda. */
  function slowFile(name: string, bytes: Uint8Array) {
    let finish!: () => void
    const file = new File([bytes], name)
    const done = new Promise<ArrayBuffer>((resolve) => {
      finish = () => resolve(bytes.slice().buffer)
    })
    vi.spyOn(file, 'arrayBuffer').mockReturnValue(done)
    return { file, finish }
  }

  function choose(file: File) {
    fireEvent.change(screen.getByLabelText('Arquivo SRD'), { target: { files: [file] } })
  }

  it('mostra o processamento e descarta o resultado de um arquivo já substituído', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const first = slowFile('d_primeiro.srd', utf8(LAB_SRD))
    choose(first.file)
    expect(await screen.findByText(/Lendo e interpretando d_primeiro\.srd/)).toBeInTheDocument()

    const second = slowFile('d_outro.srd', utf8(SMALL_SRD))
    choose(second.file)
    second.finish()
    await screen.findByRole('navigation', { name: 'Estrutura do DataWindow' })
    expect(tree().getByRole('button', { name: 'Texto t_outro' })).toBeInTheDocument()

    await act(async () => first.finish())
    expect(screen.getByText('d_outro.srd')).toBeInTheDocument()
    expect(screen.queryByText(/SEGREDO_/)).toBeNull()
  })

  it('fechar durante a leitura descarta o resultado que chegar depois', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const slow = slowFile('d_primeiro.srd', utf8(LAB_SRD))
    choose(slow.file)
    await screen.findByText(/Lendo e interpretando/)
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    await act(async () => slow.finish())
    expect(screen.getByText('Nenhum arquivo aberto')).toBeInTheDocument()
  })
})

describe('Leitor de SRD (laboratório): falhas', () => {
  it('erro de parsing: posição e mensagem, sem visualização parcial', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    await openFile(srdFile(utf8(INVALID_SRD)))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Erro de parsing')
    expect(alert).toHaveTextContent('linha 3, coluna 36')
    expect(alert).toHaveTextContent('não pôde ser interpretado pela implementação atual')
    expect(screen.queryByRole('region', { name: 'Visualização do DataWindow' })).toBeNull()
  })

  it('erro de codificação', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    await openFile(srdFile(Uint8Array.from([0x61, 0xe9, 0x28])))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Erro de codificação')
    expect(alert).toHaveTextContent('Windows-1252')
  })

  it('arquivo vazio', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    await openFile(srdFile(new Uint8Array()))
    expect(await screen.findByRole('alert')).toHaveTextContent('Arquivo vazio')
  })

  it('extensão diferente é recusada antes da leitura', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = userEvent.setup({ applyAccept: false })
    const file = srdFile(utf8(LAB_SRD), 'notas.txt')
    const read = vi.spyOn(file, 'arrayBuffer')
    await user.upload(screen.getByLabelText('Arquivo SRD'), file)
    expect(await screen.findByRole('alert')).toHaveTextContent('não tem a extensão .srd')
    expect(read).not.toHaveBeenCalled()
  })
})

describe('Leitor de SRD (laboratório): o conteúdo não sai da tela', () => {
  const spies: { mockRestore: () => void }[] = []
  let fetchSpy: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    spies.push(
      vi.spyOn(XMLHttpRequest.prototype, 'open'),
      vi.spyOn(Storage.prototype, 'setItem'),
      ...(['log', 'info', 'warn', 'error', 'debug'] as const).map((method) => vi.spyOn(console, method)),
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    spies.splice(0).forEach((spy) => spy.mockRestore())
  })

  it('abrir, navegar e fechar não usa rede, armazenamento, console nem URL', async () => {
    const hashBefore = window.location.href
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await openFile(srdFile(utf8(LAB_SRD)))
    await user.click(await canvas().findByRole('button', { name: 'Texto t_nome' }))
    await user.click(details().getByRole('tab', { name: 'Origem no SRD' }))
    expect(details().getByRole('region', { name: 'Trecho do SRD' })).toHaveTextContent('SEGREDO_ROTULO')
    await user.click(details().getByRole('tab', { name: /Diagnósticos/ }))
    await user.click(details().getAllByRole('button', { name: 'Mostrar elemento' })[0])
    await openFile(srdFile(utf8(INVALID_SRD), 'd_invalido.srd'), user)
    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: 'Fechar' }))

    expect(fetchSpy).not.toHaveBeenCalled()
    for (const spy of spies) expect(spy).not.toHaveBeenCalled()
    expect(window.location.href).toBe(hashBefore)
    expect(window.location.href).not.toContain(SECRET)
    await waitFor(() => expect(screen.queryByText(/SEGREDO_/)).toBeNull())
  })
})
