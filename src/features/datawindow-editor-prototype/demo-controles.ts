import {
  band,
  button,
  column,
  compute,
  font,
  groupbox,
  LAYERS,
  line,
  MUTED,
  picture,
  rectangle,
  SMALL,
  text,
  type Box,
} from './demo-builders'
import type { ColumnObject, DemoDocument, DemoObject } from './model'

/**
 * Cenário 4, catálogo de controles: um exemplo de cada estilo de edição e de cada objeto gráfico.
 * A aparência é aproximada. Nada aqui funciona: não abre lista, não marca opção, não executa botão.
 */

const BLUE = '#2a4f7a'

/** The style name beside each sample, in the left column of the gallery. */
function caption(name: string, y: number, content: string) {
  return text('detail', name, [18, y, 138, 22], content, { font: font(11, true), color: BLUE, align: 'right' })
}

function sample(name: string, box: Box, look: Partial<ColumnObject> = {}): ColumnObject {
  return column('detail', name, box, look)
}

function hint(name: string, y: number, content: string) {
  return text('detail', name, [372, y, 316, 22], content, { font: SMALL, color: MUTED })
}

const objects: DemoObject[] = [
  // Header
  text('header', 'titulo_t', [12, 8, 420, 26], 'Galeria de controles', { font: font(17, true), color: BLUE }),
  text('header', 'subtitulo_t', [12, 34, 600, 16], 'Aparência aproximada de cada estilo de edição e objeto gráfico. Nenhum deles responde a cliques.', {
    font: SMALL,
    color: MUTED,
  }),
  line('header', 'l_titulo', [12, 55, 696, 1], BLUE),

  // Detail: estilos de edição
  groupbox('detail', 'gb_estilos', [12, 6, 696, 250], 'Estilos de edição de Column'),
  caption('edit_t', 28, 'Edit'),
  sample('ex_edit', [160, 28, 200, 22]),
  hint('edit_h', 28, 'Texto livre, com borda 3D baixa'),
  caption('editmask_t', 56, 'EditMask'),
  sample('ex_editmask', [160, 56, 120, 22], { format: '##.###-###', editStyle: 'EditMask' }),
  hint('editmask_h', 56, 'Máscara de formato mostrada nas propriedades'),
  caption('ddlb_t', 84, 'DropDownListBox'),
  sample('ex_ddlb', [160, 84, 200, 22], { editStyle: 'DropDownListBox', options: ['Opção A', 'Opção B', 'Opção C'] }),
  hint('ddlb_h', 84, 'Lista fixa de valores; a seta não abre a lista'),
  caption('dddw_t', 112, 'DropDownDataWindow'),
  sample('ex_dddw', [160, 112, 200, 22], { editStyle: 'DropDownDataWindow' }),
  hint('dddw_h', 112, 'Lista vinda de outra DataWindow, não simulada'),
  caption('checkbox_t', 140, 'CheckBox'),
  sample('ex_checkbox', [160, 140, 200, 22], {
    editStyle: 'CheckBox',
    checkboxText: 'Opção marcada',
    border: 'none',
    fill: null,
  }),
  hint('checkbox_h', 140, 'Valor S/N mostrado como caixa de seleção'),
  caption('radio_t', 168, 'RadioButtons'),
  sample('ex_radio', [160, 168, 200, 22], {
    editStyle: 'RadioButtons',
    options: ['Baixa', 'Média', 'Alta'],
    border: 'none',
    fill: null,
  }),
  hint('radio_h', 168, 'Uma opção por valor, lado a lado'),
  caption('multiline_t', 196, 'Edit, várias linhas'),
  sample('ex_multiline', [160, 196, 200, 50], { multiline: true }),
  hint('multiline_h', 196, 'Quebra de linha automática'),

  // Detail: objetos de apresentação
  groupbox('detail', 'gb_objetos', [12, 266, 696, 178], 'Objetos de apresentação'),
  caption('text_t', 288, 'Text'),
  text('detail', 'ex_text', [160, 288, 200, 22], 'Rótulo de exemplo', { font: font(12, true) }),
  caption('compute_t', 316, 'Computed Field'),
  compute('detail', 'ex_compute', [160, 316, 200, 22], "'Total: ' + string(10 * 3)", { border: 'line' }),
  caption('button_t', 346, 'Button'),
  button('detail', 'ex_button', [160, 344, 96, 26], 'Botão'),
  button('detail', 'ex_button_padrao', [264, 344, 96, 26], 'Padrão', { isDefault: true, font: font(12, true) }),
  caption('picture_t', 380, 'Picture'),
  picture('detail', 'ex_picture', [160, 378, 80, 58], 'imagem_exemplo.bmp'),

  // Detail: objetos gráficos, inside the right half of the group
  text('detail', 'graficos_t', [400, 288, 290, 18], 'Objetos gráficos', { font: font(11, true), color: BLUE }),
  line('detail', 'ex_line', [400, 316, 140, 1], '#1c2430'),
  text('detail', 'line_t', [552, 308, 136, 18], 'Line', { font: SMALL, color: MUTED }),
  line('detail', 'ex_line_grossa', [400, 334, 140, 3], BLUE),
  text('detail', 'line_grossa_t', [552, 327, 136, 18], 'Line mais espessa', { font: SMALL, color: MUTED }),
  rectangle('detail', 'ex_rectangle', [400, 352, 140, 40], '#1c2430', null),
  text('detail', 'rectangle_t', [552, 362, 136, 18], 'Rectangle sem fundo', { font: SMALL, color: MUTED }),
  rectangle('detail', 'ex_rectangle_fundo', [400, 398, 140, 38], BLUE, '#dbe6f2'),
  text('detail', 'rectangle_fundo_t', [552, 408, 136, 18], 'Rectangle com fundo', { font: SMALL, color: MUTED }),

  // Footer
  text('footer', 'rodape_t', [12, 4, 600, 16], 'Catálogo demonstrativo · aparência não validada no PowerBuilder', {
    font: SMALL,
    color: MUTED,
  }),
]

export const DEMO_CONTROLES: DemoDocument = {
  name: 'dw_demo_controles',
  title: 'Galeria de controles',
  style: 'Freeform',
  features: ['Seis estilos de edição', 'Button, Picture, Line, Rectangle e GroupBox', 'Aparência aproximada'],
  width: 720,
  bands: [band('header', 60), band('detail', 452), band('footer', 24)],
  layers: LAYERS,
  objects,
  values: {},
  rows: [
    {
      ex_edit: 'Texto digitado',
      ex_editmask: '12.345-678',
      ex_ddlb: 'Opção B',
      ex_dddw: 'Item da lista',
      ex_checkbox: 'S',
      ex_radio: 'Média',
      ex_multiline: 'Um texto mais longo, que ocupa mais de uma linha.',
      ex_compute: 'Total: 30',
    },
  ],
}
