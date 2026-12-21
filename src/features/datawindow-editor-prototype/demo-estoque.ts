import {
  band,
  BOLD,
  column,
  compute,
  font,
  integer,
  LAYERS,
  line,
  money,
  MUTED,
  rectangle,
  RULE,
  SMALL,
  sumOf,
  text,
} from './demo-builders'
import type { Align, DemoDocument, DemoObject, TextObject, Values } from './model'

/** Cenário 1, Tabular avançado: muitas colunas, larguras e alturas diferentes, destaques e separadores. */

const SLATE = '#2b3a4a'
const HEADING = '#e4e9ef'
const HIGHLIGHT = '#fff6d8'

/** Two-line headings, as in a dense list. */
function heading(name: string, x: number, width: number, content: string, align: Align = 'left'): TextObject {
  return text('header', name, [x, 70, width, 34], content, {
    font: font(11, true),
    fill: HEADING,
    border: 'raised',
    align,
    multiline: true,
  })
}

/** The x and width of each column, reused by headings, detail and summary. */
const COL = {
  codigo: [12, 64],
  descricao: [78, 236],
  categoria: [316, 112],
  unidade: [430, 44],
  minimo: [476, 66],
  saldo: [544, 78],
  custo: [624, 88],
  valor: [714, 104],
  giro: [820, 62],
  situacao: [884, 70],
  ativo: [956, 32],
} as const

const objects: DemoObject[] = [
  // Header
  rectangle('header', 'r_titulo', [0, 0, 1000, 40], SLATE, SLATE),
  text('header', 'titulo_t', [12, 6, 380, 28], 'Posição de estoque por item', {
    font: font(16, true),
    color: '#ffffff',
  }),
  text('header', 'filtro_t', [12, 46, 520, 18], 'Filtro: todos os depósitos · somente itens ativos e inativos', {
    font: SMALL,
    color: MUTED,
  }),
  compute('header', 'c_data', [700, 10, 288, 20], "'Posição em ' + string(today(), 'dd/mm/yyyy')", {
    color: '#ffffff',
    align: 'right',
  }),
  compute('header', 'c_pagina_topo', [788, 46, 200, 18], "'Página ' + page() + ' de ' + pageCount()", {
    font: SMALL,
    color: MUTED,
    align: 'right',
  }),
  heading('codigo_t', ...COL.codigo, 'Código'),
  heading('descricao_t', ...COL.descricao, 'Descrição do item\nObservação'),
  heading('categoria_t', ...COL.categoria, 'Categoria'),
  heading('unidade_t', ...COL.unidade, 'Un.', 'center'),
  heading('minimo_t', ...COL.minimo, 'Estoque\nmínimo', 'right'),
  heading('saldo_t', ...COL.saldo, 'Saldo\natual', 'right'),
  heading('custo_t', ...COL.custo, 'Custo\nmédio', 'right'),
  heading('valor_t', ...COL.valor, 'Valor em\nestoque', 'right'),
  heading('giro_t', ...COL.giro, 'Giro\n(dias)', 'right'),
  heading('situacao_t', ...COL.situacao, 'Situação', 'center'),
  heading('ativo_t', ...COL.ativo, 'Ativo', 'center'),
  line('header', 'l_cabecalho', [12, 105, 976, 2], SLATE),

  // Detail: a taller row, with a second line under the description
  rectangle('detail', 'r_destaque_saldo', [COL.saldo[0], 0, COL.saldo[1], 40], '#f3e3a8', HIGHLIGHT),
  column('detail', 'codigo', [COL.codigo[0], 4, COL.codigo[1], 18], { border: 'none', fill: null, font: font(11) }),
  column('detail', 'descricao', [COL.descricao[0], 3, COL.descricao[1], 18], {
    border: 'none',
    fill: null,
    font: font(12, true),
  }),
  column('detail', 'observacao', [COL.descricao[0], 21, COL.descricao[1], 16], {
    border: 'none',
    fill: null,
    font: { ...SMALL, italic: true },
    color: MUTED,
  }),
  column('detail', 'categoria', [COL.categoria[0], 4, COL.categoria[1], 18], {
    editStyle: 'DropDownListBox',
    options: ['Escritório', 'Limpeza', 'Informática', 'Copa'],
  }),
  column('detail', 'unidade', [COL.unidade[0], 4, COL.unidade[1], 18], { border: 'none', fill: null, align: 'center' }),
  column('detail', 'estoque_minimo', [COL.minimo[0], 4, COL.minimo[1], 18], {
    format: '#,##0',
    border: 'none',
    fill: null,
    align: 'right',
    color: MUTED,
  }),
  column('detail', 'saldo', [COL.saldo[0], 4, COL.saldo[1], 18], {
    format: '#,##0',
    editStyle: 'EditMask',
    border: 'none',
    fill: null,
    align: 'right',
    font: BOLD,
  }),
  column('detail', 'custo_medio', [COL.custo[0], 4, COL.custo[1], 18], {
    format: '#,##0.00',
    editStyle: 'EditMask',
    border: 'none',
    fill: null,
    align: 'right',
  }),
  compute('detail', 'c_valor_estoque', [COL.valor[0], 4, COL.valor[1], 18], 'saldo * custo_medio', {
    format: '#,##0.00',
    align: 'right',
  }),
  compute('detail', 'c_giro', [COL.giro[0], 4, COL.giro[1], 18], 'saldo / consumo_diario', {
    format: '##0',
    align: 'right',
    color: MUTED,
  }),
  compute('detail', 'c_situacao', [COL.situacao[0] + 4, 7, COL.situacao[1] - 8, 16], "if(saldo < estoque_minimo, 'Repor', 'Normal')", {
    font: font(10, true),
    align: 'center',
    border: 'line',
    color: '#7a4b00',
    fill: '#fdebc8',
  }),
  column('detail', 'ativo', [COL.ativo[0] + 9, 6, 14, 14], {
    editStyle: 'CheckBox',
    border: 'none',
    fill: null,
    align: 'center',
  }),
  line('detail', 'l_linha', [12, 39, 976, 1], '#dde2e8'),

  // Summary
  line('summary', 'l_total', [12, 4, 976, 2], SLATE),
  text('summary', 'itens_t', [12, 12, 120, 20], 'Itens listados:', { font: BOLD }),
  compute('summary', 'c_itens', [134, 12, 60, 20], 'count(codigo for all)', { format: '#,##0', font: BOLD }),
  text('summary', 'repor_t', [210, 12, 130, 20], 'Abaixo do mínimo:', { color: '#7a4b00' }),
  compute('summary', 'c_repor', [342, 12, 60, 20], "sum(if(saldo < estoque_minimo, 1, 0) for all)", {
    format: '#,##0',
    color: '#7a4b00',
    font: BOLD,
  }),
  text('summary', 'total_t', [COL.custo[0], 12, COL.custo[1], 20], 'Total:', { font: BOLD, align: 'right' }),
  compute('summary', 'c_total', [COL.valor[0], 12, COL.valor[1], 20], 'sum(saldo * custo_medio for all)', {
    format: '#,##0.00',
    align: 'right',
    font: font(12, true),
    border: 'line',
    fill: '#eef2f6',
  }),
  text('summary', 'nota_t', [12, 38, 700, 16], 'Itens, quantidades e valores fictícios, criados para esta demonstração.', {
    font: SMALL,
    color: MUTED,
  }),

  // Footer
  line('footer', 'l_rodape', [12, 3, 976, 1], RULE),
  text('footer', 'rodape_t', [12, 7, 420, 16], 'Empresa Exemplo · relatório de demonstração', {
    font: SMALL,
    color: MUTED,
  }),
  compute('footer', 'c_pagina', [788, 7, 200, 16], "'Página ' + page()", { font: SMALL, color: MUTED, align: 'right' }),

  // Layer: a watermark drawn over the paper
  text('foreground', 'marca_dagua_t', [640, 44, 140, 22], 'DEMONSTRAÇÃO', {
    font: font(12, true),
    color: '#c9d2dc',
    align: 'center',
    border: 'line',
  }),
]

interface Item {
  codigo: string
  descricao: string
  observacao: string
  categoria: string
  unidade: string
  minimo: number
  saldo: number
  custo: number
  consumo: number
  ativo: boolean
}

type ItemData = [string, string, string, string, string, number, number, number, number, boolean]

const DATA: ItemData[] = [
  ['A-0101', 'Bloco de notas adesivas', 'Cores sortidas', 'Escritório', 'PC', 40, 112, 6.4, 4, true],
  ['A-0102', 'Clipe metálico nº 2', 'Caixa com 100 unidades', 'Escritório', 'CX', 20, 14, 3.9, 1, true],
  ['A-0145', 'Envelope pardo A4', '', 'Escritório', 'UN', 200, 680, 0.42, 25, true],
  ['B-0210', 'Detergente neutro', 'Frasco de 500 ml', 'Limpeza', 'UN', 60, 48, 2.85, 6, true],
  ['B-0233', 'Pano multiuso', 'Rolo com 50 panos', 'Limpeza', 'RL', 10, 22, 18.7, 1, true],
  ['C-0301', 'Cabo de rede 2 m', 'Categoria ilustrativa', 'Informática', 'UN', 15, 9, 12.5, 1, true],
  ['C-0317', 'Mouse óptico', '', 'Informática', 'UN', 8, 31, 39.9, 1, true],
  ['C-0350', 'Teclado padrão', 'Modelo fictício', 'Informática', 'UN', 8, 6, 74.0, 1, true],
  ['D-0402', 'Copo descartável 200 ml', 'Pacote com 100', 'Copa', 'PC', 30, 95, 7.2, 8, true],
  ['D-0410', 'Café torrado 500 g', '', 'Copa', 'PC', 24, 18, 21.9, 3, true],
  ['D-0415', 'Açúcar refinado 1 kg', '', 'Copa', 'PC', 12, 40, 4.6, 2, false],
  ['A-0190', 'Etiqueta adesiva', 'Folha com 30 etiquetas', 'Escritório', 'FL', 100, 340, 0.95, 12, true],
]

const ITEMS: Item[] = DATA.map(([codigo, descricao, observacao, categoria, unidade, minimo, saldo, custo, consumo, ativo]) => ({
  codigo,
  descricao,
  observacao,
  categoria,
  unidade,
  minimo,
  saldo,
  custo,
  consumo,
  ativo,
}))

const rows: Values[] = ITEMS.map(item => ({
  codigo: item.codigo,
  descricao: item.descricao,
  observacao: item.observacao || '—',
  categoria: item.categoria,
  unidade: item.unidade,
  estoque_minimo: integer(item.minimo),
  saldo: integer(item.saldo),
  custo_medio: money(item.custo),
  c_valor_estoque: money(item.saldo * item.custo),
  c_giro: integer(Math.round(item.saldo / item.consumo)),
  c_situacao: item.saldo < item.minimo ? 'Repor' : 'Normal',
  ativo: item.ativo ? 'S' : 'N',
}))

export const DEMO_ESTOQUE: DemoDocument = {
  name: 'dw_demo_estoque',
  title: 'Posição de estoque',
  style: 'Tabular',
  features: ['11 colunas de larguras variadas', 'Títulos em duas linhas', 'Linha de detalhe em dois níveis', 'Coluna em destaque'],
  width: 1000,
  bands: [band('header', 108), band('detail', 40), band('summary', 60, '#fafbfc'), band('footer', 26)],
  layers: LAYERS,
  objects,
  values: {
    c_data: 'Posição em 15/01/2030',
    c_pagina_topo: 'Página 1 de 1',
    c_itens: integer(ITEMS.length),
    c_repor: integer(ITEMS.filter(item => item.saldo < item.minimo).length),
    c_total: money(sumOf(ITEMS, item => item.saldo * item.custo)),
    c_pagina: 'Página 1',
  },
  rows,
}
