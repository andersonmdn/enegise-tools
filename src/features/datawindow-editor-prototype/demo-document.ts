import { at, BOLD, column, compute, INK, integer, money, MUTED, REGULAR, RULE, sumOf, text } from './demo-builders'
import type { Align, DemoDocument, DemoObject, TextObject, Values } from './model'

const NAVY = '#24405f'
const HEADING = '#dfe5ec'

function heading(name: string, x: number, width: number, content: string, align: Align = 'left'): TextObject {
  return text('header', name, [x, 118, width, 22], content, { font: BOLD, fill: HEADING, border: 'raised', align })
}

const objects: DemoObject[] = [
  // Header
  { ...at('header', 'r_titulo', [0, 0, 820, 44]), kind: 'rectangle', color: NAVY, fill: NAVY },
  text('header', 'titulo_t', [14, 8, 340, 28], 'Relação de pedidos', {
    font: { family: 'Tahoma', size: 18, bold: true },
    color: '#ffffff',
  }),
  text('header', 'emissao_t', [590, 12, 90, 20], 'Emissão:', { color: '#ffffff', align: 'right' }),
  compute('header', 'c_emissao', [684, 12, 122, 20], 'today()', {
    color: '#ffffff',
    format: 'dd/mm/yyyy',
    align: 'right',
  }),
  {
    ...at('header', 'gb_identificacao', [12, 52, 796, 56]),
    kind: 'groupbox',
    text: 'Identificação',
    font: REGULAR,
    color: INK,
  },
  text('header', 'pedido_t', [24, 74, 56, 22], 'Pedido:', { align: 'right' }),
  column('header', 'pedido', [84, 74, 88, 22], { format: '000000', align: 'right' }),
  text('header', 'cliente_t', [188, 74, 56, 22], 'Cliente:', { align: 'right' }),
  column('header', 'cliente', [248, 74, 260, 22]),
  text('header', 'situacao_t', [520, 74, 68, 22], 'Situação:', { align: 'right' }),
  column('header', 'situacao', [592, 74, 204, 22], { editStyle: 'DropDownListBox' }),
  heading('codigo_t', 12, 80, 'Código'),
  heading('descricao_t', 94, 220, 'Descrição'),
  heading('unidade_t', 316, 72, 'Unidade'),
  heading('quantidade_t', 390, 92, 'Quantidade', 'right'),
  heading('valor_unitario_t', 484, 124, 'Valor unitário', 'right'),
  heading('valor_item_t', 610, 124, 'Valor do item', 'right'),
  heading('entregue_t', 736, 72, 'Entregue', 'center'),

  // Detail
  column('detail', 'codigo', [12, 3, 80, 22], { format: '@@-@@@' }),
  column('detail', 'descricao', [94, 3, 220, 22]),
  column('detail', 'unidade', [316, 3, 72, 22], { editStyle: 'DropDownListBox' }),
  column('detail', 'quantidade', [390, 3, 92, 22], { format: '#,##0', editStyle: 'EditMask', align: 'right' }),
  column('detail', 'valor_unitario', [484, 3, 124, 22], {
    format: '#,##0.00',
    editStyle: 'EditMask',
    align: 'right',
  }),
  compute('detail', 'c_valor_item', [610, 3, 124, 22], 'quantidade * valor_unitario', {
    format: '#,##0.00',
    align: 'right',
  }),
  column('detail', 'entregue', [736, 3, 72, 22], {
    editStyle: 'CheckBox',
    align: 'center',
    border: 'none',
    fill: null,
  }),
  { ...at('detail', 'l_item', [12, 27, 796, 1]), kind: 'line', color: '#d3d9e0' },

  // Summary
  { ...at('summary', 'l_total', [12, 4, 796, 2]), kind: 'line', color: RULE },
  text('summary', 'observacao_t', [12, 16, 420, 20], 'Valores fictícios, criados para esta demonstração.', {
    color: MUTED,
  }),
  { ...at('summary', 'r_total', [444, 14, 364, 70]), kind: 'rectangle', color: RULE, fill: '#f1f4f7' },
  text('summary', 'itens_t', [456, 20, 144, 18], 'Itens:', { align: 'right' }),
  compute('summary', 'c_itens', [610, 20, 124, 18], 'count(codigo for all)', { format: '#,##0', align: 'right' }),
  text('summary', 'quantidade_total_t', [456, 38, 144, 18], 'Quantidade total:', { align: 'right' }),
  compute('summary', 'c_quantidade_total', [610, 38, 124, 18], 'sum(quantidade for all)', {
    format: '#,##0',
    align: 'right',
  }),
  text('summary', 'total_t', [456, 58, 144, 20], 'Total do pedido:', { font: BOLD, align: 'right' }),
  compute('summary', 'c_total', [610, 58, 124, 20], 'sum(quantidade * valor_unitario for all)', {
    font: { family: 'Tahoma', size: 13, bold: true },
    color: NAVY,
    format: '#,##0.00',
    align: 'right',
  }),

  // Footer
  { ...at('footer', 'l_rodape', [12, 4, 796, 1]), kind: 'line', color: RULE },
  text('footer', 'rodape_t', [12, 9, 420, 18], 'Empresa Exemplo · documento de demonstração', { color: MUTED }),
  compute('footer', 'c_pagina', [608, 9, 200, 18], "'Página ' + page() + ' de ' + pageCount()", {
    color: MUTED,
    align: 'right',
  }),

  // Layers, positioned from the top of the paper
  { ...at('background', 'r_fundo_titulos', [0, 113, 820, 31]), kind: 'rectangle', color: '#e3e9ef', fill: '#eef2f6' },
  text('foreground', 'carimbo_t', [370, 10, 108, 24], 'AMOSTRA', {
    font: BOLD,
    color: '#ffd98a',
    align: 'center',
    border: 'line',
  }),
]

const ITEMS = [
  { codigo: '10-001', descricao: 'Caderno pautado, 96 folhas', unidade: 'UN', quantidade: 120, preco: 14.9, entregue: true },
  { codigo: '10-014', descricao: 'Caneta esferográfica azul', unidade: 'CX', quantidade: 35, preco: 42.5, entregue: true },
  { codigo: '12-230', descricao: 'Papel sulfite A4, 75 g/m²', unidade: 'PC', quantidade: 200, preco: 27.35, entregue: false },
  { codigo: '15-007', descricao: 'Grampeador de mesa', unidade: 'UN', quantidade: 12, preco: 58, entregue: true },
  { codigo: '18-112', descricao: 'Pasta suspensa com visor e etiqueta', unidade: 'UN', quantidade: 450, preco: 3.8, entregue: false },
  { codigo: '21-045', descricao: 'Organizador de mesa, 4 divisórias', unidade: 'UN', quantidade: 8, preco: 89.9, entregue: false },
]

const rows: Values[] = ITEMS.map(item => ({
  codigo: item.codigo,
  descricao: item.descricao,
  unidade: item.unidade,
  quantidade: integer(item.quantidade),
  valor_unitario: money(item.preco),
  c_valor_item: money(item.quantidade * item.preco),
  entregue: item.entregue ? 'S' : 'N',
}))

export const DEMO_DOCUMENT: DemoDocument = {
  name: 'dw_demo_pedidos',
  style: 'Tabular',
  width: 820,
  bands: [
    { id: 'header', name: 'Header', height: 144, fill: '#ffffff' },
    { id: 'detail', name: 'Detail', height: 30, fill: '#ffffff' },
    { id: 'summary', name: 'Summary', height: 92, fill: '#ffffff' },
    { id: 'footer', name: 'Footer', height: 32, fill: '#fafbfc' },
  ],
  layers: [
    { id: 'background', name: 'Background' },
    { id: 'foreground', name: 'Foreground' },
  ],
  objects,
  values: {
    c_emissao: '15/01/2030',
    pedido: '000123',
    cliente: 'Comércio Exemplo Ltda.',
    situacao: 'Em separação',
    c_itens: integer(ITEMS.length),
    c_quantidade_total: integer(sumOf(ITEMS, item => item.quantidade)),
    c_total: money(sumOf(ITEMS, item => item.quantidade * item.preco)),
    c_pagina: 'Página 1 de 1',
  },
  rows,
}
