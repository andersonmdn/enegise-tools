import {
  band,
  BOLD,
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
  RULE,
  SMALL,
  text,
  type Box,
} from './demo-builders'
import type { ColumnObject, DemoDocument, DemoObject, TextObject } from './model'

/** Cenário 2, Freeform detalhado: formulário com agrupamentos, botões, imagem e objetos sobrepostos. */

const TEAL = '#1f5f66'

/** A right-aligned label, as forms usually have beside each field. */
function label(name: string, box: Box, content: string, look: Partial<TextObject> = {}): TextObject {
  return text('detail', name, box, content, { align: 'right', ...look })
}

function field(name: string, box: Box, look: Partial<ColumnObject> = {}): ColumnObject {
  return column('detail', name, box, look)
}

const objects: DemoObject[] = [
  // Header
  rectangle('header', 'r_titulo', [0, 0, 780, 60], '#cfe0e2', '#e8f1f2'),
  picture('header', 'p_logo', [12, 8, 44, 44], 'logo_exemplo.png'),
  text('header', 'titulo_t', [66, 6, 400, 28], 'Cadastro de fornecedor', { font: font(18, true), color: TEAL }),
  text('header', 'subtitulo_t', [66, 34, 400, 18], 'Formulário de demonstração com dados inventados', {
    font: SMALL,
    color: MUTED,
  }),
  compute('header', 'c_emissao', [560, 10, 208, 18], "'Emitido em ' + string(today(), 'dd/mm/yyyy')", {
    font: SMALL,
    color: MUTED,
    align: 'right',
  }),
  compute('header', 'c_usuario', [560, 30, 208, 18], "'Usuário: ' + usuario_atual", {
    font: SMALL,
    color: MUTED,
    align: 'right',
  }),

  // Detail: identificação
  groupbox('detail', 'gb_identificacao', [12, 8, 756, 118], 'Identificação'),
  label('codigo_t', [20, 30, 96, 22], 'Código:'),
  field('codigo', [120, 30, 80, 22], { format: '000000', editStyle: 'EditMask', align: 'right', font: BOLD }),
  label('tipo_pessoa_t', [212, 30, 92, 22], 'Tipo:'),
  field('tipo_pessoa', [308, 30, 190, 22], {
    editStyle: 'RadioButtons',
    options: ['Física', 'Jurídica'],
    border: 'none',
    fill: null,
  }),
  field('ativo', [604, 30, 150, 22], {
    editStyle: 'CheckBox',
    checkboxText: 'Cadastro ativo',
    border: 'none',
    fill: null,
  }),
  label('razao_social_t', [20, 58, 96, 22], 'Razão social:'),
  field('razao_social', [120, 58, 634, 22], { font: BOLD }),
  label('documento_t', [20, 86, 96, 22], 'Documento:'),
  field('documento', [120, 86, 150, 22], { format: '##.###.###/####-##', editStyle: 'EditMask' }),
  label('categoria_t', [280, 86, 80, 22], 'Categoria:'),
  field('categoria', [364, 86, 210, 22], { editStyle: 'DropDownDataWindow' }),
  label('desde_t', [580, 86, 60, 22], 'Desde:'),
  field('desde', [644, 86, 110, 22], { format: 'dd/mm/yyyy', editStyle: 'EditMask' }),

  // Detail: endereço
  groupbox('detail', 'gb_endereco', [12, 134, 470, 146], 'Endereço'),
  label('cep_t', [20, 156, 80, 22], 'CEP:'),
  field('cep', [104, 156, 90, 22], { format: '#####-###', editStyle: 'EditMask' }),
  button('detail', 'b_consultar_cep', [200, 156, 96, 22], 'Consultar…'),
  label('logradouro_t', [20, 184, 80, 22], 'Logradouro:'),
  field('logradouro', [104, 184, 370, 22]),
  label('numero_t', [20, 212, 80, 22], 'Número:'),
  field('numero', [104, 212, 60, 22], { align: 'right' }),
  label('complemento_t', [170, 212, 90, 22], 'Complemento:'),
  field('complemento', [264, 212, 210, 22]),
  label('cidade_t', [20, 240, 80, 22], 'Cidade:'),
  field('cidade', [104, 240, 250, 22]),
  label('uf_t', [358, 240, 30, 22], 'UF:'),
  field('uf', [392, 240, 82, 22], { editStyle: 'DropDownListBox', options: ['AA', 'BB', 'CC'] }),

  // Detail: contato
  groupbox('detail', 'gb_contato', [490, 134, 278, 146], 'Contato'),
  label('contato_t', [498, 156, 70, 22], 'Nome:'),
  field('contato', [572, 156, 188, 22]),
  label('telefone_t', [498, 184, 70, 22], 'Telefone:'),
  field('telefone', [572, 184, 130, 22], { format: '(##) #####-####', editStyle: 'EditMask' }),
  label('email_t', [498, 212, 70, 22], 'E-mail:'),
  field('email', [572, 212, 188, 22]),
  label('preferencia_t', [498, 240, 70, 22], 'Preferência:'),
  field('preferencia', [572, 240, 188, 22], {
    editStyle: 'RadioButtons',
    options: ['E-mail', 'Telefone'],
    border: 'none',
    fill: null,
  }),

  // Detail: condições comerciais
  groupbox('detail', 'gb_condicoes', [12, 288, 470, 122], 'Condições comerciais'),
  label('prazo_t', [20, 310, 110, 22], 'Prazo (dias):'),
  field('prazo', [134, 310, 60, 22], { format: '##0', editStyle: 'EditMask', align: 'right' }),
  label('pagamento_t', [204, 310, 80, 22], 'Pagamento:'),
  field('pagamento', [288, 310, 186, 22], {
    editStyle: 'DropDownListBox',
    options: ['Boleto', 'Transferência', 'Cartão'],
  }),
  label('limite_t', [20, 338, 110, 22], 'Limite de crédito:'),
  field('limite', [134, 338, 120, 22], { format: '#,##0.00', editStyle: 'EditMask', align: 'right' }),
  label('desconto_t', [264, 338, 100, 22], 'Desconto (%):'),
  field('desconto', [368, 338, 60, 22], { format: '#0.0', editStyle: 'EditMask', align: 'right' }),
  field('nota_eletronica', [20, 370, 220, 22], {
    editStyle: 'CheckBox',
    checkboxText: 'Emite nota fiscal eletrônica',
    border: 'none',
    fill: null,
  }),
  field('retencao', [252, 370, 220, 22], {
    editStyle: 'CheckBox',
    checkboxText: 'Sujeito a retenção',
    border: 'none',
    fill: null,
  }),

  // Detail: observações
  groupbox('detail', 'gb_observacoes', [490, 288, 278, 122], 'Observações'),
  field('observacao', [498, 310, 262, 92], { multiline: true }),

  // Detail: resumo, with a stamp drawn over the rectangle
  rectangle('detail', 'r_resumo', [12, 420, 756, 66], RULE, '#f3f6f8'),
  text('detail', 'situacao_t', [24, 426, 240, 20], 'Situação cadastral', { font: font(14, true) }),
  compute('detail', 'c_situacao', [24, 448, 300, 30], "if(ativo = 'S', 'Regular', 'Suspenso')", {
    font: font(20, true),
    color: TEAL,
  }),
  text('detail', 'alteracao_t', [340, 430, 140, 18], 'Última alteração:', { font: SMALL, color: MUTED, align: 'right' }),
  field('ultima_alteracao', [484, 430, 110, 18], {
    format: 'dd/mm/yyyy hh:mm',
    border: 'none',
    fill: null,
    font: SMALL,
    color: MUTED,
  }),
  text('detail', 'carimbo_t', [600, 436, 156, 36], 'EM REVISÃO', {
    font: font(16, true),
    color: '#b4232a',
    align: 'center',
    border: 'line',
  }),
  line('detail', 'l_acoes', [12, 496, 756, 1], '#d3d9e0'),
  button('detail', 'b_historico', [12, 506, 110, 28], 'Histórico…'),
  button('detail', 'b_confirmar', [552, 506, 104, 28], 'Confirmar', { isDefault: true, font: BOLD }),
  button('detail', 'b_cancelar', [664, 506, 104, 28], 'Cancelar'),

  // Footer
  line('footer', 'l_rodape', [12, 3, 756, 1], RULE),
  text('footer', 'rodape_t', [12, 7, 500, 16], 'Empresa Exemplo · formulário de demonstração · dados fictícios', {
    font: SMALL,
    color: MUTED,
  }),
]

export const DEMO_CADASTRO: DemoDocument = {
  name: 'dw_demo_cadastro',
  title: 'Cadastro de fornecedor',
  style: 'Freeform',
  features: ['Cinco GroupBox', 'RadioButtons, CheckBox, DDLB e DDDW', 'Botões e imagem', 'Objetos sobrepostos'],
  width: 780,
  bands: [band('header', 60), band('detail', 544), band('footer', 26)],
  layers: LAYERS,
  objects,
  values: {
    c_emissao: 'Emitido em 15/01/2030',
    c_usuario: 'Usuário: demonstracao',
  },
  rows: [
    {
      codigo: '004217',
      tipo_pessoa: 'Jurídica',
      ativo: 'S',
      razao_social: 'Distribuidora Exemplo de Materiais Ltda.',
      documento: '00.000.000/0001-00',
      categoria: 'Material de escritório',
      desde: '02/05/2026',
      cep: '00000-000',
      logradouro: 'Rua das Amostras',
      numero: '100',
      complemento: 'Galpão 2',
      cidade: 'Cidade Exemplo',
      uf: 'AA',
      contato: 'Pessoa Fictícia',
      telefone: '(00) 00000-0000',
      email: 'contato@exemplo.invalid',
      preferencia: 'E-mail',
      prazo: '30',
      pagamento: 'Boleto',
      limite: '25.000,00',
      desconto: '2,5',
      nota_eletronica: 'S',
      retencao: 'N',
      observacao: 'Entrega somente em dias úteis. Texto inventado para mostrar um campo de várias linhas.',
      c_situacao: 'Regular',
      ultima_alteracao: '14/01/2030 16:42',
    },
  ],
}
