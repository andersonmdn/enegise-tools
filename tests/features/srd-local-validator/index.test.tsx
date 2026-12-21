import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import SrdLocalValidatorPage from '@/features/srd-local-validator'
import { INVALID_SRD, SECRET, VALID_COUNTS, VALID_SRD } from './fixtures'

const NOTICE = 'VALIDAÇÃO LOCAL — O TEXTO NÃO É ENVIADO — SEM VALIDAÇÃO BYTE A BYTE'

const input = () => screen.getByRole('textbox', { name: 'Conteúdo do SRD' }) as HTMLTextAreaElement
const validate = () => userEvent.click(screen.getByRole('button', { name: 'Validar SRD' }))
const result = () => screen.getByRole('region', { name: 'Resultado' })

/** Colar é um único evento de mudança; digitar caractere a caractere seria lento e interpreta `{` e `[`. */
function paste(text: string) {
  fireEvent.change(input(), { target: { value: text } })
}

/** Toda saída possível do texto para fora da aba, e toda forma de guardá-lo. */
interface Channels {
  network: ReturnType<typeof vi.fn>[]
  storage: MockInstance[]
  console: MockInstance[]
  cookie: MockInstance
}

let channels: Channels

function watchChannels(): Channels {
  const network = ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource'].map((name) => {
    const fn = vi.fn()
    vi.stubGlobal(name, fn)
    return fn
  })
  const beacon = vi.fn(() => true)
  Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true })
  network.push(beacon)
  const idb = vi.fn()
  vi.stubGlobal('indexedDB', { open: idb, deleteDatabase: idb })

  const storage = [
    vi.spyOn(Storage.prototype, 'setItem'),
    vi.spyOn(Storage.prototype, 'getItem'),
  ]
  const consoleSpies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((level) =>
    vi.spyOn(console, level).mockImplementation(() => {}),
  )
  const cookie = vi.spyOn(document, 'cookie', 'set')
  return { network: [...network, idb], storage, console: consoleSpies, cookie }
}

function expectNothingLeft(channels: Channels) {
  for (const fn of channels.network) expect(fn).not.toHaveBeenCalled()
  // A página não usa armazenamento; nenhuma chamada carrega o texto.
  for (const spy of channels.storage) {
    expect(JSON.stringify(spy.mock.calls)).not.toContain(SECRET)
  }
  expect(channels.storage[0]).not.toHaveBeenCalled()
  expect(channels.cookie).not.toHaveBeenCalled()
  for (const spy of channels.console) expect(JSON.stringify(spy.mock.calls)).not.toContain(SECRET)
  expect(window.location.href).not.toContain(SECRET)
  expect(decodeURIComponent(window.location.href)).not.toContain(SECRET)
  expect(localStorage.length).toBe(0)
  expect(sessionStorage.length).toBe(0)
}

describe('Validador Local de SRD', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    channels = watchChannels()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('mostra título, explicação, aviso permanente, área de texto e ações', () => {
    render(<SrdLocalValidatorPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Validador Local de SRD' })).toBeInTheDocument()
    expect(screen.getByText(NOTICE)).toBeInTheDocument()
    expect(screen.getByText(/hospedagem pública/)).toHaveTextContent('extensões instaladas no navegador')
    expect(input()).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Validar SRD' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Limpar' })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /importar|exportar|salvar|baixar/i })).not.toBeInTheDocument()
    expect(document.querySelector('input[type="file"]')).toBeNull()
  })

  it('desliga corretor e preenchimento automático, que podem enviar o texto para fora', () => {
    render(<SrdLocalValidatorPage />)
    expect(input()).toHaveAttribute('spellcheck', 'false')
    expect(input()).toHaveAttribute('autocomplete', 'off')
    expect(input()).toHaveAttribute('autocorrect', 'off')
    expect(input()).toHaveAttribute('data-gramm', 'false')
  })

  it('aceita um SRD válido e mostra as contagens e a comparação textual', async () => {
    render(<SrdLocalValidatorPage />)
    paste(VALID_SRD)
    await validate()

    expect(result()).toHaveTextContent('Sintaxe aceita pelo parser')
    expect(result()).toHaveTextContent(`Instruções identificadas${VALID_COUNTS.statements}`)
    expect(result()).toHaveTextContent(`Instruções preservadas como conteúdo bruto${VALID_COUNTS.rawStatements}`)
    expect(result()).toHaveTextContent(`Atributos com valor preservado${VALID_COUNTS.attributes}`)
    expect(result()).toHaveTextContent('Texto reconstruído idêntico ao original')
    expect(result()).toHaveTextContent(/Tempo de processamento[\d,]+ ms/)
    expect(result()).toHaveTextContent('não entre bytes')
    expect(result()).toHaveTextContent('finais de linha originais também não são conferidos')
    expect(result().textContent).not.toContain(SECRET)
    expectNothingLeft(channels)
  })

  it('recusa um SRD inválido com linha e coluna, sem mostrar trechos do texto', async () => {
    render(<SrdLocalValidatorPage />)
    paste(INVALID_SRD)
    await validate()

    expect(screen.getByRole('alert')).toHaveTextContent('Sintaxe não aceita pelo parser')
    expect(screen.getByRole('alert')).toHaveTextContent('linha 3, coluna 36')
    expect(result().textContent).not.toContain(SECRET)
    expect(result().textContent).not.toMatch(/esperado|inesperado/)
    expectNothingLeft(channels)
  })

  it('avisa que não há o que validar quando o texto está vazio', async () => {
    render(<SrdLocalValidatorPage />)
    await validate()
    expect(result()).toHaveTextContent('o texto está vazio')
    paste('  \r\n ')
    await validate()
    expect(result()).toHaveTextContent('o texto está vazio')
  })

  it('descarta o resultado quando o texto muda', async () => {
    render(<SrdLocalValidatorPage />)
    paste(VALID_SRD)
    await validate()
    paste(INVALID_SRD)
    expect(result()).not.toHaveTextContent('Sintaxe aceita')
    expect(result()).toHaveTextContent('Cole o conteúdo do SRD')
  })

  it('limpa o texto e o resultado e devolve o foco à área de texto', async () => {
    render(<SrdLocalValidatorPage />)
    paste(VALID_SRD)
    await validate()
    await userEvent.click(screen.getByRole('button', { name: 'Limpar' }))

    expect(input()).toHaveValue('')
    expect(input()).toHaveFocus()
    expect(result()).toHaveTextContent('Cole o conteúdo do SRD')
    expect(document.body.textContent).not.toContain(SECRET)
    expect(screen.getByRole('button', { name: 'Limpar' })).toBeDisabled()
  })

  it('não guarda o texto ao sair e voltar para a tela', async () => {
    const { unmount } = render(<SrdLocalValidatorPage />)
    paste(VALID_SRD)
    await validate()
    unmount()

    render(<SrdLocalValidatorPage />)
    expect(input()).toHaveValue('')
    expect(document.body.textContent).not.toContain(SECRET)
    expectNothingLeft(channels)
  })
})
