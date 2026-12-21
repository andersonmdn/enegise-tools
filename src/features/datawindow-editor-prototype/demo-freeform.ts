import { at, BOLD, column, compute, integer, MUTED, INK, money, REGULAR, RULE, sumOf, text } from './demo-builders'
import type { DemoDocument, DemoObject } from './model'

const GREEN = '#2f5148'

const objects: DemoObject[] = [
  // Header
  { ...at('header', 'r_titulo', [0, 0, 640, 44]), kind: 'rectangle', color: GREEN, fill: GREEN },
  text('header', 'titulo_t', [14, 8, 320, 28], 'Ficha de equipamento', {
    font: { family: 'Tahoma', size: 18, bold: true },
    color: '#ffffff',
  }),
  compute('header', 'c_emissao', [488, 12, 138, 20], "'Emissão: ' + string(today())", {
    color: '#ffffff',
    align: 'right',
  }),

  // Detail: each label sits beside its field
  {
    ...at('detail', 'gb_dados', [12, 8, 420, 140]),
    kind: 'groupbox',
    text: 'Dados gerais',
    font: REGULAR,
    color: INK,
  },
  text('detail', 'patrimonio_t', [20, 28, 84, 22], 'Patrimônio:', { align: 'right' }),
  column('detail', 'patrimonio', [108, 28, 104, 22], { format: '00000', editStyle: 'EditMask' }),
  text('detail', 'situacao_t', [218, 28, 66, 22], 'Situação:', { align: 'right' }),
  column('detail', 'situacao', [288, 28, 134, 22], { editStyle: 'DropDownListBox' }),
  text('detail', 'descricao_t', [20, 56, 84, 22], 'Descrição:', { align: 'right' }),
  column('detail', 'descricao', [108, 56, 314, 22]),
  text('detail', 'fabricante_t', [20, 84, 84, 22], 'Fabricante:', { align: 'right' }),
  column('detail', 'fabricante', [108, 84, 314, 22]),
  text('detail', 'modelo_t', [20, 112, 84, 22], 'Modelo:', { align: 'right' }),
  column('detail', 'modelo', [108, 112, 104, 22]),
  text('detail', 'serie_t', [218, 112, 66, 22], 'Nº série:', { align: 'right' }),
  column('detail', 'serie', [288, 112, 134, 22]),

  { ...at('detail', 'r_etiqueta', [448, 15, 180, 133]), kind: 'rectangle', color: RULE, fill: '#eef3f0' },
  text('detail', 'etiqueta_t', [458, 22, 160, 18], 'Etiqueta', { color: MUTED, align: 'center' }),
  compute('detail', 'c_etiqueta', [458, 42, 160, 42], "'EQ-' + string(patrimonio, '00000')", {
    font: { family: 'Tahoma', size: 24, bold: true },
    color: GREEN,
    align: 'center',
  }),
  text('detail', 'setor_t', [458, 92, 160, 18], 'Setor', { color: MUTED, align: 'center' }),
  column('detail', 'setor', [468, 112, 140, 24], { align: 'center' }),

  {
    ...at('detail', 'gb_aquisicao', [12, 156, 300, 112]),
    kind: 'groupbox',
    text: 'Aquisição',
    font: REGULAR,
    color: INK,
  },
  text('detail', 'data_compra_t', [20, 176, 114, 22], 'Data da compra:', { align: 'right' }),
  column('detail', 'data_compra', [138, 176, 96, 22], { format: 'dd/mm/yyyy', editStyle: 'EditMask' }),
  text('detail', 'valor_compra_t', [20, 204, 114, 22], 'Valor:', { align: 'right' }),
  column('detail', 'valor_compra', [138, 204, 164, 22], {
    format: '#,##0.00',
    editStyle: 'EditMask',
    align: 'right',
  }),
  text('detail', 'vida_util_t', [20, 232, 114, 22], 'Vida útil (meses):', { align: 'right' }),
  column('detail', 'vida_util', [138, 232, 56, 22], { format: '##0', editStyle: 'EditMask', align: 'right' }),

  text('detail', 'observacao_t', [328, 156, 200, 18], 'Observações:'),
  column('detail', 'observacao', [328, 176, 300, 92], { multiline: true }),

  text('detail', 'depreciacao_t', [12, 278, 134, 22], 'Depreciação mensal:', { font: BOLD }),
  compute('detail', 'c_depreciacao', [150, 278, 162, 22], 'valor_compra / vida_util', {
    font: BOLD,
    format: '#,##0.00',
    align: 'right',
    border: 'line',
  }),
  column('detail', 'em_garantia', [328, 278, 22, 22], { editStyle: 'CheckBox', border: 'none', fill: null }),
  text('detail', 'em_garantia_t', [350, 278, 120, 22], 'Em garantia'),
  { ...at('detail', 'l_ficha', [12, 311, 616, 2]), kind: 'line', color: RULE },

  // Summary
  compute('summary', 'c_fichas', [12, 9, 200, 20], "string(count(patrimonio for all)) + ' fichas'", { color: MUTED }),
  text('summary', 'total_t', [360, 9, 130, 20], 'Valor total:', { font: BOLD, align: 'right' }),
  compute('summary', 'c_total', [494, 9, 134, 20], 'sum(valor_compra for all)', {
    font: BOLD,
    format: '#,##0.00',
    align: 'right',
  }),

  // Footer
  { ...at('footer', 'l_rodape', [12, 3, 616, 1]), kind: 'line', color: RULE },
  text('footer', 'rodape_t', [12, 7, 360, 18], 'Empresa Exemplo · documento de demonstração', { color: MUTED }),
  compute('footer', 'c_pagina', [468, 7, 160, 18], "'Página ' + page()", { color: MUTED, align: 'right' }),
]

const ITEMS = [
  {
    patrimonio: '00042',
    situacao: 'Em uso',
    descricao: 'Projetor multimídia portátil',
    fabricante: 'Fabricante Exemplo',
    modelo: 'PX-200',
    serie: 'EX-000-0042',
    setor: 'Sala de reunião',
    compra: '10/03/2029',
    valor: 3600,
    meses: 48,
    garantia: true,
    observacao: 'Acompanha controle remoto e bolsa de transporte. Trocar o filtro de ar a cada seis meses.',
  },
  {
    patrimonio: '00057',
    situacao: 'Em manutenção',
    descricao: 'Impressora de etiquetas',
    fabricante: 'Outra Marca Fictícia',
    modelo: 'ET-10',
    serie: 'EX-000-0057',
    setor: 'Almoxarifado',
    compra: '22/08/2027',
    valor: 1250.4,
    meses: 60,
    garantia: false,
    observacao: 'Aguardando peça de reposição.',
  },
]

export const DEMO_FREEFORM: DemoDocument = {
  name: 'dw_demo_ficha',
  style: 'Freeform',
  width: 640,
  bands: [
    { id: 'header', name: 'Header', height: 48, fill: '#ffffff' },
    { id: 'detail', name: 'Detail', height: 320, fill: '#ffffff' },
    { id: 'summary', name: 'Summary', height: 38, fill: '#f6f8f7' },
    { id: 'footer', name: 'Footer', height: 30, fill: '#ffffff' },
  ],
  layers: [
    { id: 'background', name: 'Background' },
    { id: 'foreground', name: 'Foreground' },
  ],
  objects,
  values: {
    c_emissao: 'Emissão: 15/01/2030',
    c_fichas: `${ITEMS.length} fichas`,
    c_total: money(sumOf(ITEMS, item => item.valor)),
    c_pagina: 'Página 1',
  },
  rows: ITEMS.map(item => ({
    patrimonio: item.patrimonio,
    situacao: item.situacao,
    descricao: item.descricao,
    fabricante: item.fabricante,
    modelo: item.modelo,
    serie: item.serie,
    setor: item.setor,
    data_compra: item.compra,
    valor_compra: money(item.valor),
    vida_util: integer(item.meses),
    observacao: item.observacao,
    em_garantia: item.garantia ? 'S' : 'N',
    c_etiqueta: `EQ-${item.patrimonio}`,
    c_depreciacao: money(item.valor / item.meses),
  })),
}
