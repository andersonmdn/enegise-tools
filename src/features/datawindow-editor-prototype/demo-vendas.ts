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
  percent,
  rectangle,
  RULE,
  SMALL,
  sumOf,
  text,
} from './demo-builders'
import type { Align, DemoDocument, DemoGroup, DemoObject, TextObject } from './model'

/**
 * Cenário 3, agrupamento e totais. Só visual: as bandas de grupo e os totais são desenhados a partir de
 * valores escritos à mão. Não representa suporte a `group(...)` nem a `compute(...)` no parser.
 */

const PLUM = '#4b3a63'
const GROUP_FILL = '#f1eef6'

const COL = {
  vendedor: [40, 300],
  pedidos: [350, 90],
  valor: [450, 140],
  participacao: [600, 148],
} as const

function heading(name: string, [x, width]: readonly [number, number], content: string, align: Align): TextObject {
  return text('header', name, [x, 54, width, 20], content, { font: font(11, true), color: PLUM, align })
}

const objects: DemoObject[] = [
  // Header
  text('header', 'titulo_t', [12, 6, 420, 26], 'Vendas por região', { font: font(17, true), color: PLUM }),
  text('header', 'periodo_t', [12, 32, 420, 18], 'Período: janeiro a março de 2030 · valores fictícios', {
    font: SMALL,
    color: MUTED,
  }),
  compute('header', 'c_data', [560, 10, 188, 18], 'today()', { format: 'dd/mm/yyyy', font: SMALL, color: MUTED, align: 'right' }),
  heading('vendedor_t', COL.vendedor, 'Vendedor', 'left'),
  heading('pedidos_t', COL.pedidos, 'Pedidos', 'right'),
  heading('valor_t', COL.valor, 'Valor vendido', 'right'),
  heading('participacao_t', COL.participacao, '% da região', 'right'),
  line('header', 'l_cabecalho', [12, 75, 736, 1], PLUM),

  // Group header: one per region
  rectangle('group_header_1', 'r_grupo', [12, 6, 736, 26], '#d9d1e6', GROUP_FILL),
  column('group_header_1', 'regiao', [20, 8, 300, 22], { border: 'none', fill: null, font: font(13, true), color: PLUM }),
  compute('group_header_1', 'c_vendedores', [560, 8, 180, 22], "string(count(vendedor for group 1)) + ' vendedores'", {
    font: SMALL,
    color: MUTED,
    align: 'right',
  }),

  // Detail
  column('detail', 'vendedor', [COL.vendedor[0], 2, COL.vendedor[1], 18], { border: 'none', fill: null }),
  column('detail', 'pedidos', [COL.pedidos[0], 2, COL.pedidos[1], 18], {
    format: '#,##0',
    border: 'none',
    fill: null,
    align: 'right',
  }),
  column('detail', 'valor', [COL.valor[0], 2, COL.valor[1], 18], {
    format: '#,##0.00',
    border: 'none',
    fill: null,
    align: 'right',
  }),
  compute('detail', 'c_participacao', [COL.participacao[0], 2, COL.participacao[1], 18], 'valor / sum(valor for group 1)', {
    format: '0.0%',
    align: 'right',
    color: MUTED,
  }),

  // Group trailer: subtotals of the region
  line('group_trailer_1', 'l_subtotal', [350, 3, 398, 1], RULE),
  compute('group_trailer_1', 'c_subtotal_t', [40, 7, 300, 20], "'Subtotal ' + regiao", { font: BOLD }),
  compute('group_trailer_1', 'c_subtotal_pedidos', [COL.pedidos[0], 7, COL.pedidos[1], 20], 'sum(pedidos for group 1)', {
    format: '#,##0',
    font: BOLD,
    align: 'right',
  }),
  compute('group_trailer_1', 'c_subtotal_valor', [COL.valor[0], 7, COL.valor[1], 20], 'sum(valor for group 1)', {
    format: '#,##0.00',
    font: BOLD,
    align: 'right',
  }),
  compute('group_trailer_1', 'c_subtotal_geral', [COL.participacao[0], 7, COL.participacao[1], 20], 'sum(valor for group 1) / sum(valor for all)', {
    format: '0.0%',
    font: BOLD,
    color: PLUM,
    align: 'right',
  }),

  // Summary
  line('summary', 'l_total_1', [12, 6, 736, 1], PLUM),
  line('summary', 'l_total_2', [12, 9, 736, 1], PLUM),
  text('summary', 'total_t', [40, 16, 300, 22], 'Total geral', { font: font(13, true), color: PLUM }),
  compute('summary', 'c_total_pedidos', [COL.pedidos[0], 16, COL.pedidos[1], 22], 'sum(pedidos for all)', {
    format: '#,##0',
    font: font(13, true),
    align: 'right',
  }),
  compute('summary', 'c_total_valor', [COL.valor[0], 16, COL.valor[1], 22], 'sum(valor for all)', {
    format: '#,##0.00',
    font: font(13, true),
    color: PLUM,
    align: 'right',
    border: 'line',
  }),
  compute('summary', 'c_media', [COL.participacao[0], 40, COL.participacao[1], 16], "'Média: ' + string(avg(valor for all), '#,##0.00')", {
    font: SMALL,
    color: MUTED,
    align: 'right',
  }),

  // Footer
  text('footer', 'rodape_t', [12, 4, 420, 16], 'Empresa Exemplo · relatório de demonstração', { font: SMALL, color: MUTED }),
  compute('footer', 'c_pagina', [548, 4, 200, 16], "'Página ' + page()", { font: SMALL, color: MUTED, align: 'right' }),
]

const REGIONS: { regiao: string; vendedores: [string, number, number][] }[] = [
  {
    regiao: 'Região Alfa',
    vendedores: [
      ['Vendedor A-01', 42, 18350.4],
      ['Vendedor A-02', 35, 15120],
      ['Vendedor A-03', 18, 7410.75],
    ],
  },
  {
    regiao: 'Região Beta',
    vendedores: [
      ['Vendedor B-01', 51, 22980.1],
      ['Vendedor B-02', 27, 11045.6],
    ],
  },
  {
    regiao: 'Região Gama',
    vendedores: [
      ['Vendedor C-01', 39, 16700],
      ['Vendedor C-02', 30, 12395.2],
      ['Vendedor C-03', 22, 9870.9],
      ['Vendedor C-04', 12, 4310.35],
    ],
  },
]

const all = REGIONS.flatMap(region => region.vendedores)
const grandTotal = sumOf(all, ([, , valor]) => valor)

const groups: DemoGroup[] = REGIONS.map(({ regiao, vendedores }) => {
  const total = sumOf(vendedores, ([, , valor]) => valor)
  return {
    values: {
      regiao,
      c_vendedores: `${vendedores.length} vendedores`,
      c_subtotal_t: `Subtotal ${regiao}`,
      c_subtotal_pedidos: integer(sumOf(vendedores, ([, pedidos]) => pedidos)),
      c_subtotal_valor: money(total),
      c_subtotal_geral: percent(total / grandTotal),
    },
    rows: vendedores.map(([vendedor, pedidos, valor]) => ({
      vendedor,
      pedidos: integer(pedidos),
      valor: money(valor),
      c_participacao: percent(valor / total),
    })),
  }
})

export const DEMO_VENDAS: DemoDocument = {
  name: 'dw_demo_vendas',
  title: 'Vendas por região',
  style: 'Group',
  features: ['Header e Trailer de grupo', 'Subtotais e total geral', 'Seis bandas de alturas diferentes'],
  width: 760,
  bands: [
    band('header', 78),
    band('group-header', 36, '#ffffff', 'regiao'),
    band('detail', 22),
    band('group-trailer', 32, '#ffffff', 'regiao'),
    band('summary', 60, '#fbfafd'),
    band('footer', 24),
  ],
  layers: LAYERS,
  objects,
  values: {
    c_data: '15/01/2030',
    c_total_pedidos: integer(sumOf(all, ([, pedidos]) => pedidos)),
    c_total_valor: money(grandTotal),
    c_media: `Média: ${money(grandTotal / all.length)}`,
    c_pagina: 'Página 1',
  },
  rows: groups.flatMap(group => group.rows),
  groups,
}
