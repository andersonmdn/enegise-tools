import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { EMPTY_LAYOUT_SRD, REPEAT_SRD, REPEAT_SRD_LINES, REPEAT_TABLE, utf16 } from './fixtures'

/**
 * Cenários A a F da etapa 7 na interface, com SRDs fictícios em `units=1` (a 100%, pixels =
 * valores nativos). Bandas de `REPEAT_SRD` no desenho: header 0–40, header.1 40–60,
 * detail 60–180, trailer.1 180–196, summary 196–226, footer 226–246. Bandas de
 * `EMPTY_LAYOUT_SRD`: header 0–40, detail 40–140. Cada cenário termina exportando e reimportando.
 */

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const details = () => within(screen.getByRole('complementary', { name: 'Detalhes' }))
const side = () => within(screen.getByRole('complementary', { name: 'Estrutura' }))
const layoutBar = () => within(screen.getByRole('toolbar', { name: 'Layout e controles' }))
const control = (name: string) => canvas().getByRole('button', { name })
const paper = () => screen.getByTestId('design-paper')
const bandArea = (id: string) => within(paper().querySelector<HTMLElement>(`[data-band="${id}"]`)!)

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

async function open(text: string, name = 'd_ficticio.srd', user = userEvent.setup()) {
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf16(text, 'le')], name))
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
  expect([decoded.encoding, decoded.bom, decoded.lineEndings.kind]).toEqual(['utf-16le', true, 'crlf'])
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([bytes], 'd_ficticio_editado.srd'))
  await screen.findByRole('navigation', { name: 'Estrutura do DataWindow' })
  return decoded.text
}

function clickPaper(x: number, y: number) {
  fireEvent.pointerDown(paper(), { button: 0, clientX: x, clientY: y })
  fireEvent.pointerUp(window, { clientX: x, clientY: y })
}

function drag(node: HTMLElement, from: [number, number], to: [number, number]) {
  fireEvent.pointerDown(node, { button: 0, clientX: from[0], clientY: from[1] })
  fireEvent.pointerMove(window, { clientX: to[0], clientY: to[1] })
  fireEvent.pointerUp(window, { clientX: to[0], clientY: to[1] })
}

async function setField(user: User, label: string, value: string) {
  const field = details().getByRole('textbox', { name: label })
  await user.clear(field)
  await user.type(field, `${value}{Enter}`)
}

const lineOf = (text: string, name: string) => text.split('\r\n').find((line) => line.includes(` name=${name} `))!

describe('Cenário A: Columns repetidas', () => {
  it('mostra as instâncias por campo, insere e duplica objetos do mesmo campo, edita cada um, exporta e reimporta', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(REPEAT_SRD)
    await user.click(side().getByRole('tab', { name: 'Campos de dados (3)' }))
    const fields = () => within(side().getByRole('region', { name: 'Campos de dados' }))
    expect(fields().getAllByTestId('field-usage-count').map((node) => node.dataset.count)).toEqual(['1', '2', '0'])

    // O objeto repetido mostra os demais objetos do mesmo campo.
    await user.click(control('Coluna situacao_1'))
    expect(details().getByTestId('field-instances')).toHaveTextContent('2 objetos visuais mostram este campo')

    // Outro objeto para codigo, inserido no detail.
    await user.click(fields().getByRole('button', { name: 'Inserir outro objeto de codigo no layout' }))
    clickPaper(200, 150)
    expect(control('Coluna codigo_1').style).toMatchObject({ left: '200px', top: '90px' })
    await setField(user, 'Largura', '90')

    // Duplicar a situacao (estilo checkbox): mesmo id, nome situacao_2.
    await user.click(control('Coluna situacao'))
    await user.click(layoutBar().getByRole('button', { name: 'Duplicar' }))
    expect(control('Coluna situacao_2')).toHaveAttribute('aria-pressed', 'true')
    await setField(user, 'X', '250')
    await user.click(side().getByRole('tab', { name: 'Campos de dados (3)' }))
    expect(fields().getAllByTestId('field-usage-count').map((node) => node.dataset.count)).toEqual(['2', '3', '0'])

    const text = await exportAndReopen(user)
    expect(text).toContain(REPEAT_TABLE)
    expect(lineOf(text, 'codigo_1')).toMatch(/^column\(band=detail id=1 .* x="200" y="90" height="16" width="90" /)
    expect(lineOf(text, 'situacao_2')).toMatch(/^column\(band=detail id=2 .* x="250" .*checkbox\.on="S"/)
    // Os originais não mudaram.
    expect(lineOf(text, 'codigo')).toBe(REPEAT_SRD_LINES.find((line) => line.includes(' name=codigo '))!)
    expect(lineOf(text, 'situacao')).toBe(REPEAT_SRD_LINES.find((line) => line.includes(' name=situacao '))!)
    await user.click(side().getByRole('tab', { name: 'Campos de dados (3)' }))
    expect(fields().getAllByTestId('field-usage-count').map((node) => node.dataset.count)).toEqual(['2', '3', '0'])
  })
})

describe('Cenário B: Compute sem modelo no arquivo', () => {
  it('cria pelo modelo sintético com a expressão, edita, duplica, exporta e preserva a expressão', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(EMPTY_LAYOUT_SRD)
    await user.click(layoutBar().getByRole('button', { name: 'Criar Compute' }))
    expect(screen.getByRole('note')).toHaveTextContent(/modelo sintético da ferramenta/)
    clickPaper(20, 60)
    const dialog = within(await screen.findByRole('dialog', { name: 'Novo Compute' }))
    await user.type(dialog.getByRole('textbox', { name: 'Expressão' }), 'campo_unico * 3')
    await user.click(dialog.getByRole('button', { name: 'Criar Compute' }))

    expect(control('Compute compute_1').style).toMatchObject({ left: '20px', top: '20px', width: '80px' })
    expect(details().getByText(/modelo sintético da ferramenta/)).toBeInTheDocument()
    expect(details().queryByText(/Herdados do modelo/)).not.toBeInTheDocument()
    expect(within(details().getByRole('region', { name: 'O que este elemento cita' })).getByText(/campo campo_unico/)).toBeInTheDocument()
    await setField(user, 'Formato', '#,##0')
    await user.click(layoutBar().getByRole('button', { name: 'Duplicar' }))
    expect(control('Compute compute_2')).toBeInTheDocument()

    const text = await exportAndReopen(user)
    expect(lineOf(text, 'compute_1')).toMatch(/^compute\(band=detail alignment="0" expression="campo_unico \* 3" .* format="#,##0" name=compute_1 /)
    expect(lineOf(text, 'compute_2')).toContain('expression="campo_unico * 3"')
  })
})

describe('Cenário C: formas geométricas', () => {
  it('cria Rectangle e RoundRectangle sintéticos, edita preenchimento e traço, redimensiona, move, exporta e reimporta', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(EMPTY_LAYOUT_SRD)
    await user.click(layoutBar().getByRole('button', { name: 'Criar Rectangle' }))
    clickPaper(10, 50)
    await setField(user, 'Cor do preenchimento', '255')
    await setField(user, 'Espessura do traço', '3')
    await setField(user, 'Estilo do traço (pen.style)', '1')
    const rect = control('Retângulo r_1')
    const face = rect.querySelector<HTMLElement>('[data-shape="rectangle"]')!
    expect(face.style.background).toBe('rgb(255, 0, 0)')
    expect(face.style.border).toBe('3px dashed rgb(0, 0, 0)')

    const handle = rect.querySelector('[data-handle="se"]')!
    drag(handle as HTMLElement, [0, 0], [20, 10])
    expect(control('Retângulo r_1').style).toMatchObject({ width: '80px', height: '50px' })
    drag(control('Retângulo r_1'), [15, 55], [45, 65])
    expect(control('Retângulo r_1').style).toMatchObject({ left: '40px', top: '20px' })

    await user.click(layoutBar().getByRole('button', { name: 'Criar RoundRectangle' }))
    clickPaper(200, 50)
    await setField(user, 'Raio horizontal dos cantos (ellipsewidth)', '20')

    const text = await exportAndReopen(user)
    expect(lineOf(text, 'r_1')).toBe(
      'rectangle(band=detail x="40" y="20" height="50" width="80" name=r_1 visible="1" brush.hatch="6" brush.color="255" pen.style="1" pen.width="3" pen.color="0" background.mode="1" background.color="16777215" )',
    )
    expect(lineOf(text, 'rr_1')).toMatch(/^roundrectangle\(band=detail ellipseheight="8" ellipsewidth="20" x="200" y="10" /)
  })

  it('desenha as formas lidas com cor, estilo e raio aproximados', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    await open(REPEAT_SRD)
    expect(paper().querySelector('[data-shape-line]')!.getAttribute('stroke')).toBe('#ff0000')
    expect(paper().querySelector('[data-shape-line]')!.getAttribute('stroke-dasharray')).toBe('12 6')
    const round = control('Retângulo arredondado rr_moldura').querySelector<HTMLElement>('[data-shape]')!
    expect(round.style.borderRadius).toBe('16px / 12px')
    expect(control('Elipse oval_marca').querySelector<HTMLElement>('[data-shape]')!.style.borderStyle).toBe('dotted')
  })
})

describe('Cenário D: Bitmap', () => {
  it('identifica a origem, move e redimensiona preservando o filename; $$HEX$$ fica somente leitura', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(REPEAT_SRD)
    await user.click(control('Imagem p_externa'))
    const origin = within(details().getByRole('region', { name: 'Origem da imagem' }))
    expect(origin.getByText(/Referência a arquivo externo \(caminho absoluto\), formato \.png/)).toBeInTheDocument()
    await setField(user, 'X', '250')
    await setField(user, 'Largura', '40')

    await user.click(control('Imagem p_codificada'))
    expect(within(details().getByRole('region', { name: 'Origem da imagem' })).getByText(/\$\$HEX\$\$/)).toBeInTheDocument()
    expect(details().queryByRole('textbox', { name: 'Arquivo da imagem' })).not.toBeInTheDocument()
    await setField(user, 'Y', '6')

    const text = await exportAndReopen(user)
    expect(lineOf(text, 'p_externa')).toBe(
      'bitmap(band=header filename="C:\\imagens_ficticias\\logo_ficticio.png" x="250" y="4" height="32" width="40" border="0" name=p_externa visible="1" )',
    )
    expect(lineOf(text, 'p_codificada')).toContain('filename="$$HEX2$$e900e900$$ENDHEX$$.bmp" x="340" y="6"')
  })

  it('Bitmap sem modelo no arquivo pede o arquivo da imagem e nunca o carrega', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(EMPTY_LAYOUT_SRD)
    await user.click(layoutBar().getByRole('button', { name: 'Criar Bitmap' }))
    clickPaper(30, 60)
    const dialog = within(await screen.findByRole('dialog', { name: 'Novo Bitmap' }))
    await user.type(dialog.getByRole('textbox', { name: 'Arquivo da imagem' }), 'imagem_ficticia.bmp')
    await user.click(dialog.getByRole('button', { name: 'Criar Bitmap' }))
    expect(control('Imagem p_1')).toHaveTextContent('imagem: imagem_ficticia.bmp')
    expect(paper().querySelector('img')).toBeNull()
    expect(fetchSpy).not.toHaveBeenCalled()
    const text = await exportAndReopen(user)
    expect(lineOf(text, 'p_1')).toBe('bitmap(band=detail filename="imagem_ficticia.bmp" x="30" y="20" height="32" width="32" border="0" name=p_1 visible="1" )')
  })
})

describe('Cenário E: mudar de banda', () => {
  it('pelo painel e por arraste; árvore e desenho acompanham; Undo e Redo; exporta e reimporta', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(REPEAT_SRD)
    await user.click(control('Texto t_titulo'))
    const band = () => details().getByRole('combobox', { name: 'Banda' })
    expect(band()).toHaveValue('header')
    await user.selectOptions(band(), 'detail')
    expect(bandArea('detail').getByRole('button', { name: 'Texto t_titulo' })).toBeInTheDocument()
    expect(bandArea('header').queryByRole('button', { name: 'Texto t_titulo' })).not.toBeInTheDocument()
    expect(band()).toHaveValue('detail')

    await user.click(screen.getByRole('button', { name: 'Desfazer' }))
    expect(bandArea('header').getByRole('button', { name: 'Texto t_titulo' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Refazer' }))
    expect(bandArea('detail').getByRole('button', { name: 'Texto t_titulo' })).toBeInTheDocument()

    // Arrastar o Compute do summary (196–226) até o footer (226–246): uma operação só.
    drag(control('Compute c_soma'), [20, 205], [20, 232])
    expect(bandArea('footer').getByRole('button', { name: 'Compute c_soma' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Desfazer/ })).toHaveAttribute('title', expect.stringMatching(/Mudar Compute c_soma para Footer/))

    // Column repetida para o trailer do grupo: o campo continua o mesmo.
    await user.click(control('Coluna situacao_1'))
    await user.selectOptions(band(), 'trailer.1')
    expect(bandArea('trailer.1').getByRole('button', { name: 'Coluna situacao_1' })).toBeInTheDocument()

    const text = await exportAndReopen(user)
    expect(text).toContain(REPEAT_TABLE)
    expect(lineOf(text, 't_titulo')).toMatch(/^text\(band=detail .* x="10" y="8" /)
    // y no summary 4, deslocamento de 27 e topo do footer 30 abaixo do topo do summary: 4 + 27 - 30 = 1.
    expect(lineOf(text, 'c_soma')).toMatch(/^compute\(band=footer .* y="1" /)
    expect(lineOf(text, 'situacao_1')).toMatch(/^column\(band=trailer\.1 id=2 .* y="0" /)
    expect(bandArea('footer').getByRole('button', { name: 'Compute c_soma' })).toBeInTheDocument()
  })
})

describe('Cenário F: criação sem modelo', () => {
  it('Text, Line, Ellipse e GroupBox pelo modelo sintético num documento sem controles', async () => {
    render(<SrdReaderLabPage initialMode="edit" initialDetail="advanced" />)
    const user = await open(EMPTY_LAYOUT_SRD)
    for (const [label, x] of [['Text', 10], ['Line', 10], ['Ellipse', 150], ['GroupBox', 200]] as const) {
      await user.click(layoutBar().getByRole('button', { name: `Criar ${label}` }))
      clickPaper(x, label === 'Line' ? 120 : 50)
    }
    await user.click(control('Texto t_1'))
    // Texto é de várias linhas: Enter quebra a linha, sair do campo grava.
    const field = details().getByRole('textbox', { name: 'Texto' })
    await user.clear(field)
    await user.type(field, 'Rotulo')
    await user.tab()
    const text = await exportAndReopen(user)
    expect(lineOf(text, 't_1')).toContain('text="Rotulo"')
    expect(lineOf(text, 'l_1')).toMatch(/^line\(band=detail x1="10" y1="80" x2="110" y2="80" /)
    expect(lineOf(text, 'oval_1')).toMatch(/^ellipse\(band=detail x="150" y="10" height="40" width="40" /)
    expect(lineOf(text, 'gb_1')).toContain('text="Grupo"')
    // Instruções novas depois de table(...) e antes de htmltable, cada uma em linha própria.
    const lines = text.split('\r\n')
    expect(lines.findIndex((line) => line.startsWith('text('))).toBeGreaterThan(lines.findIndex((line) => line.startsWith(' retrieve=')))
    expect(lines.findIndex((line) => line.startsWith('htmltable('))).toBeGreaterThan(lines.findIndex((line) => line.startsWith('groupbox(')))
  })
})
