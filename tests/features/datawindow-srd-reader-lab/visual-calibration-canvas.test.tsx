import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { reliefUnit } from '@/features/datawindow-srd-reader-lab/rendering/typography'
import SrdReaderLabPage from '@/features/datawindow-srd-reader-lab'
import { utf8 } from './fixtures'

/**
 * Regras da calibração visual contra o Painter, num SRD inteiramente fictício: estilos de edição
 * das Columns, bordas 3D fora da caixa, GroupBox com borda de caixa, nome da Column à esquerda,
 * texto no topo da caixa e fonte em pixel inteiro. O fluxo é o do usuário (importar o arquivo).
 */
const SRD = [
  'release 22;',
  'datawindow(units=0 timer_interval=0 color=67108864 processing=0 )',
  'detail(height=600 color="536870912" )',
  'table(column=(type=char(10) name=campo_a dbname="campo_a" ) column=(type=char(1) name=campo_b dbname="campo_b" ) column=(type=char(1) name=campo_c dbname="campo_c" ) column=(type=char(1) name=campo_d dbname="campo_d" ) column=(type=char(10) name=campo_e dbname="campo_e" ) )',
  'groupbox(band=detail text="Grupo" border="2" color="33554432" x="32" y="8" height="400" width="3000" font.face="Arial" font.height="-10" font.weight="400" background.mode="1" background.color="536870912" name=gb_um )',
  'text(band=detail alignment="1" text="Rotulo:" border="0" color="33554432" x="64" y="80" height="76" width="320" font.face="Arial" font.height="-10" font.weight="400" background.mode="1" background.color="536870912" name=t_rotulo )',
  'column(band=detail id=1 alignment="1" tabsequence=10 border="5" color="33554432" x="400" y="80" height="76" width="640" format="[general]" font.face="Arial" font.height="-10" font.weight="400" background.mode="2" background.color="1073741824" dddw.name=d_ficticia dddw.displaycolumn=nome dddw.datacolumn=codigo dddw.percentwidth=0 dddw.lines=0 dddw.limit=0 dddw.allowedit=no dddw.useasborder=yes dddw.case=any dddw.vscrollbar=yes name=campo_a )',
  'column(band=detail id=2 alignment="0" tabsequence=20 border="0" color="33554432" x="1100" y="80" height="64" width="320" format="[general]" font.face="Arial" font.height="-10" font.weight="400" background.mode="2" background.color="67108864" checkbox.text="Marcar" checkbox.on="S" checkbox.off="N" checkbox.scale=no checkbox.threed=yes name=campo_b )',
  'column(band=detail id=3 alignment="0" tabsequence=30 border="5" color="33554432" x="400" y="200" height="76" width="400" format="[general]" font.face="Arial" font.height="-10" font.weight="400" background.mode="2" background.color="1073741824" ddlb.limit=0 ddlb.allowedit=no ddlb.case=any ddlb.useasborder=no name=campo_c )',
  'column(band=detail id=4 alignment="0" tabsequence=40 border="0" color="33554432" x="1100" y="200" height="128" width="640" format="[general]" values="Sim~tS/Nao~tN/" font.face="Arial" font.height="-10" font.weight="400" background.mode="2" background.color="67108864" radiobuttons.columns=2 radiobuttons.scale=no radiobuttons.threed=yes name=campo_d )',
  'groupbox(band=detail text="Outro" border="5" color="33554432" x="32" y="420" height="160" width="1200" font.face="Arial" font.height="-10" font.weight="400" background.mode="1" background.color="536870912" name=gb_dois )',
  'button(band=detail text="Botao" filename="" action="0" border="5" color="33554432" x="1400" y="440" height="92" width="400" font.face="Arial" font.height="-10" font.weight="400" background.mode="2" background.color="67108864" name=b_um )',
  'text(band=detail alignment="0" text="" border="6" color="33554432" x="2000" y="440" height="76" width="200" font.face="Arial" font.height="-10" font.weight="400" background.mode="1" background.color="536870912" name=t_vazio )',
  'column(band=detail id=5 alignment="2" tabsequence=50 border="0" color="134217857" x="1800" y="200" height="76" width="400" format="[general]" font.face="Arial" font.height="-10" font.weight="400" background.mode="1" background.color="536870912" edit.limit=10 edit.case=any name=campo_e )',
].join('\r\n')

const canvas = () => within(screen.getByRole('region', { name: 'Visualização do DataWindow' }))
const control = (name: string) => canvas().getByRole('button', { name })
const content = (name: string) => control(name).querySelector<HTMLElement>(':scope > span:not([data-border-frame]):not([aria-hidden])')!

async function open(mode: 'edit' | 'view' = 'edit') {
  render(<SrdReaderLabPage initialMode={mode} />)
  const user = userEvent.setup()
  await user.upload(screen.getByLabelText('Arquivo SRD'), new File([utf8(SRD)], 'd_calibracao_ficticio.srd'))
  await screen.findByRole('region', { name: 'Visualização do DataWindow' })
  return user
}

describe('Calibração visual: estilos de edição das Columns', () => {
  it('DropDownDataWindow com useasborder=yes mostra a seta; DropDownListBox sem useasborder não', async () => {
    await open()
    expect(control('Coluna campo_a').querySelector('[data-dropdown-arrow]')).not.toBeNull()
    expect(control('Coluna campo_a').querySelector('[data-edit-style="dddw"]')).not.toBeNull()
    expect(control('Coluna campo_c').querySelector('[data-dropdown-arrow]')).toBeNull()
    expect(control('Coluna campo_c').querySelector('[data-edit-style="ddlb"]')).not.toBeNull()
  })

  it('CheckBox: quadrado e checkbox.text, sem simular valor marcado', async () => {
    await open()
    const box = control('Coluna campo_b')
    expect(box.querySelector('[data-check-square="checkbox"]')).not.toBeNull()
    expect(box).toHaveTextContent('Marcar')
    expect(box).not.toHaveTextContent('campo_b')
  })

  it('RadioButtons: um círculo por legenda de values, nas colunas declaradas', async () => {
    await open()
    const radio = control('Coluna campo_d')
    expect(radio.querySelectorAll('[data-check-square="radio"]')).toHaveLength(2)
    expect(radio).toHaveTextContent('Sim')
    expect(radio).toHaveTextContent('Nao')
  })

  it('o nome da Column fica à esquerda, qualquer que seja o alignment (como no Painter)', async () => {
    await open()
    expect(content('Coluna campo_a')).toHaveStyle({ justifyContent: 'flex-start', textAlign: 'left' })
    expect(content('Coluna campo_e')).toHaveStyle({ justifyContent: 'flex-start', textAlign: 'left' })
    // Text continua respeitando o alignment.
    expect(content('Texto t_rotulo')).toHaveStyle({ justifyContent: 'flex-end' })
  })
})

describe('Calibração visual: bordas, grupos, cor e texto', () => {
  it('borda 5 vira moldura 3D fora da caixa, sem mudar a geometria do controle', async () => {
    await open()
    const field = control('Coluna campo_a')
    const frame = field.querySelector<HTMLElement>('[data-border-frame="lowered"]')!
    expect(frame).not.toBeNull()
    // Caixa: 640 PBU → 140 px; 76 PBU → 19 px. Moldura: 2 px para cada lado.
    expect(field).toHaveStyle({ width: '140px', height: '19px' })
    expect(frame).toHaveStyle({ width: '144px', height: '23px', left: '-2px', top: '-2px' })
    expect(content('Coluna campo_a').style.boxShadow).toBe('')
  })

  it('GroupBox com border=2 desenha caixa preta de 1 px', async () => {
    await open()
    const frame = control('Group box gb_um').querySelector<HTMLElement>('[data-groupbox-frame]')!
    expect(frame.dataset.groupboxFrame).toBe('box')
    expect(frame.style.boxShadow).toBe('rgb(0, 0, 0) 0px 0px 0px 1px inset')
  })

  it('texto no topo da caixa, fonte e altura de linha em pixel inteiro', async () => {
    await open()
    expect(content('Texto t_rotulo')).toHaveStyle({ alignItems: 'flex-start', fontSize: '13px', lineHeight: '15px' })
  })

  it('cor especial 0x08000081 é desenhada em vermelho, como observado no Painter', async () => {
    await open()
    expect(content('Coluna campo_e').style.color).toBe('rgb(255, 0, 0)')
  })
})

describe('Calibração visual: casos de borda', () => {
  it('Button com borda 5 mantém o relevo dentro da face; Text sem texto com borda 6 recebe a moldura externa', async () => {
    await open()
    expect(control('Botão b_um').querySelector('[data-border-frame]')).toBeNull()
    expect(content('Botão b_um').style.boxShadow).not.toBe('')
    expect(control('Texto t_vazio').querySelector('[data-border-frame="raised"]')).not.toBeNull()
  })

  it('GroupBox com borda diferente de 2 continua com a moldura aproximada', async () => {
    await open()
    expect(control('Group box gb_dois').querySelector<HTMLElement>('[data-groupbox-frame]')!.dataset.groupboxFrame).toBe('approximate')
  })

  it('com zoom, a moldura acompanha o relevo em pixel inteiro e a seta e o quadrado escalam', async () => {
    const user = await open()
    await user.click(screen.getByRole('button', { name: 'Ampliar zoom' }))
    const zoom = Number.parseInt(screen.getByText(/^\d+%$/).textContent!, 10) / 100
    expect(zoom).not.toBe(1)
    const field = control('Coluna campo_a')
    const frame = field.querySelector<HTMLElement>('[data-border-frame]')!
    const unit = reliefUnit(zoom)
    expect(Number.parseFloat(frame.style.width)).toBeCloseTo(Number.parseFloat(field.style.width) + 4 * unit)
    expect(Number.parseFloat(frame.style.left)).toBeCloseTo(-2 * unit)
    expect(Number.parseFloat(field.querySelector<HTMLElement>('[data-dropdown-arrow]')!.style.width)).toBeCloseTo(16 * zoom)
    expect(Number.parseFloat(control('Coluna campo_b').querySelector<HTMLElement>('[data-check-square]')!.style.width)).toBeCloseTo(13 * zoom)
  })

  it('o Inspetor mostra o tamanho do SRD em pontos e o tamanho desenhado em pixels', async () => {
    // O Inspetor é o painel do modo Visualizar.
    const user = await open('view')
    await user.click(control('Texto t_rotulo'))
    expect(screen.getByRole('complementary', { name: 'Detalhes' })).toHaveTextContent('10 pt (13 px na tela a 100%)')
  })
})
