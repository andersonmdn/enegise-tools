/**
 * SRDs escritos à mão, inteiramente fictícios, com as formas já cobertas pelos testes do parser
 * (`tests/features/datawindow-editor/syntax/parse.test.ts`). Não vêm de nenhum arquivo real.
 * Os nomes com `SEGREDO_` servem para provar que o conteúdo não sai da tela.
 */

/**
 * Documento completo para o laboratório. Cada linha cobre um caso:
 * - cabeçalho, comentário e release: metadados;
 * - datawindow com units: opções gerais;
 * - header, summary, footer e detail com altura; um group com level, que gera header.1 e trailer.1;
 * - table com duas colunas, para dividir `column=(...)` com o parser e ligar `column(id=1)`;
 * - text, column, compute, line e rectangle com posição literal: desenhados;
 * - text com visible="0": desenhado esmaecido;
 * - text com x por expressão: reconhecido, sem desenho;
 * - report com posição: tipo sem representação, só a área tracejada;
 * - graph na camada foreground: sem desenho;
 * - htmltable e data: preservados, não interpretados.
 */
export const LAB_SRD_LINES = [
  '$PBExportHeader$d_lab_ficticio.srd',
  '$PBExportComments$Exemplo fictício do laboratório',
  'release 22;',
  'datawindow(units=1 timer_interval=0 color=16777215 processing=0 )',
  'header(height=40 color="536870912" )',
  'summary(height=12 color="536870912" )',
  'footer(height=10 color="536870912" )',
  'detail(height=24 color="536870912" )',
  'table(column=(type=char(20) updatewhereclause=yes name=SEGREDO_NOME dbname="SEGREDO_TABELA.SEGREDO_NOME" )',
  ' column=(type=long updatewhereclause=yes name=codigo dbname="SEGREDO_TABELA.codigo" )',
  ' retrieve="SELECT ~"SEGREDO_NOME~", ~"codigo~" FROM ~"SEGREDO_TABELA~"" )',
  'group(level=1 header.height=20 trailer.height=16 by=("codigo" ) header.color="536870912" trailer.color="536870912" )',
  'text(band=header alignment="0" text="SEGREDO_ROTULO" border="0" color="0" x="10" y="8" height="16" width="120" name=t_nome visible="1" )',
  'column(band=detail id=1 alignment="0" border="0" color="0" x="10" y="4" height="16" width="200" visible="1" )',
  'compute(band=trailer.1 alignment="1" expression="count(codigo for group 1)" border="0" color="0" x="10" y="0" height="16" width="80" name=c_total visible="1" )',
  'line(band=header x1="0" y1="38" x2="400" y2="38" pen.style="0" pen.width="1" pen.color="0" name=l_sep visible="1" )',
  'rectangle(band=header.1 x="0" y="0" height="20" width="400" brush.hatch="6" name=r_faixa visible="1" )',
  'text(band=detail text="Oculto" x="300" y="4" height="16" width="60" name=t_oculto visible="0" )',
  'text(band=detail text="Dinamico" x="0~tif(1=1, 5, 10)" y="4" height="16" width="60" name=t_dinamico )',
  'report(band=detail dataobject="d_sub_ficticio" x="220" y="0" height="20" width="70" name=r_sub )',
  'graph(band=foreground x="0" y="0" height="50" width="50" name=g_camada )',
  'htmltable(border="1" )',
  'data("SEGREDO_VALOR",1,)',
  '',
]

export const LAB_SRD = LAB_SRD_LINES.join('\r\n')

/** Instruções de LAB_SRD: uma por linha não vazia. */
export const LAB_STATEMENTS = LAB_SRD_LINES.filter((line) => line !== '' && !line.startsWith(' ')).length

/** Mínimo e diferente do anterior, para conferir a troca de documento. */
export const SMALL_SRD = [
  'release 22;',
  'datawindow(units=0 )',
  'detail(height=30 )',
  'text(band=detail text="Outro" x="1" y="2" height="10" width="50" name=t_outro )',
  '',
].join('\n')

/** Atributo sem "=": o parser recusa o ")" da linha 3, coluna 36. */
export const INVALID_SRD = ['release 22;', 'header(height=80 )', 'text(band=header SEGREDO_SEM_IGUAL )'].join('\n')
export const INVALID_POSITION = { line: 3, column: 36 }

/** Forma das bandas de Crosstab, recusada pela gramática congelada. */
export const CROSSTAB_LIKE_SRD = ['release 22;', 'header[1](height=10 )'].join('\r\n')

export const SECRET = 'SEGREDO_'

export function utf8(text: string, bom = false): Uint8Array {
  const body = new TextEncoder().encode(text)
  return bom ? concat([0xef, 0xbb, 0xbf], body) : body
}

export function utf16(text: string, order: 'le' | 'be', bom = true): Uint8Array {
  const bytes: number[] = []
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    const pair = [code & 0xff, code >> 8]
    bytes.push(...(order === 'le' ? pair : pair.reverse()))
  }
  const prefix = bom ? (order === 'le' ? [0xff, 0xfe] : [0xfe, 0xff]) : []
  return concat(prefix, Uint8Array.from(bytes))
}

function concat(prefix: readonly number[], body: Uint8Array): Uint8Array {
  const out = new Uint8Array(prefix.length + body.length)
  out.set(prefix)
  out.set(body, prefix.length)
  return out
}

/**
 * Documento fictício para a edição avançada (etapa 5), em `units=1` (pixels a 96 DPI: o
 * desenho a 100% coincide com os valores nativos). Cada linha cobre um caso:
 * - três Text e uma Column na banda detail, com fontes diferentes (valores mistos);
 * - t_c já tem font.italic; t_a e t_b não (inclusão de atributo ausente);
 * - Text, Line e Rectangle com posição literal: modelos para criar controles;
 * - table e htmltable: estruturas que nunca podem ser removidas.
 */
export const LAYOUT_SRD_LINES = [
  '$PBExportHeader$d_layout_ficticio.srd',
  'release 22;',
  'datawindow(units=1 timer_interval=0 color=16777215 processing=0 )',
  'header(height=40 color="536870912" )',
  'summary(height=0 color="536870912" )',
  'footer(height=0 color="536870912" )',
  'detail(height=120 color="536870912" )',
  'table(column=(type=char(10) updatewhereclause=yes name=campo_a dbname="tabela_ficticia.campo_a" )',
  ' retrieve="SELECT campo_a FROM tabela_ficticia" )',
  'text(band=header alignment="0" text="Titulo" border="0" color="0" x="10" y="8" height="16" width="120" font.face="Arial" font.height="-10" font.weight="400" name=t_titulo visible="1" )',
  'line(band=header x1="0" y1="38" x2="400" y2="38" pen.style="0" pen.width="1" pen.color="0" name=l_base visible="1" )',
  'text(band=detail alignment="0" text="Primeiro" border="0" color="0" x="10" y="4" height="16" width="80" font.face="Arial" font.height="-10" font.weight="400" name=t_a visible="1" )',
  'text(band=detail alignment="0" text="Segundo" border="0" color="0" x="30" y="30" height="16" width="60" font.face="Arial" font.height="-8" font.weight="700" name=t_b visible="1" )',
  'text(band=detail alignment="1" text="Terceiro" border="0" color="0" x="50" y="70" height="20" width="100" font.face="Arial" font.height="-10" font.weight="400" font.italic="1" name=t_c visible="1" )',
  'column(band=detail id=1 alignment="0" border="0" color="0" x="200" y="4" height="16" width="90" font.face="Arial" font.height="-10" font.weight="400" name=campo_a visible="1" )',
  'rectangle(band=detail x="300" y="10" height="40" width="60" brush.hatch="6" brush.color="0" pen.style="0" pen.width="1" pen.color="0" name=r_caixa visible="1" )',
  'htmltable(border="1" )',
  '',
]

export const LAYOUT_SRD = LAYOUT_SRD_LINES.join('\r\n')

/**
 * Documento fictício para Columns, Compute e criação ampliada (etapa 6), em `units=1`. Cada linha
 * cobre um caso:
 * - table com quatro campos: dois com Column no layout (nome_ficticio, quantidade) e dois sem
 *   representação visual (valor, data_ref), que podem ser inseridos;
 * - nome_ficticio com estilo edit (modelo de Column); quantidade com editmask (não é modelo);
 * - c_total cita o valor de quantidade; c_dobro cita c_total (remover c_total é bloqueado);
 * - t_aviso cita nome_ficticio.protect numa expressão (remover a Column nome_ficticio é bloqueado,
 *   e t_aviso não serve de modelo por ter expressão);
 * - Button, GroupBox, Ellipse, RoundRectangle e Bitmap com posição literal: modelos de criação.
 */
export const STRUCTURE_SRD_LINES = [
  '$PBExportHeader$d_estrutura_ficticia.srd',
  'release 22;',
  'datawindow(units=1 timer_interval=0 color=16777215 processing=0 )',
  'header(height=40 color="536870912" )',
  'summary(height=30 color="536870912" )',
  'footer(height=0 color="536870912" )',
  'detail(height=100 color="536870912" )',
  'table(column=(type=char(20) updatewhereclause=yes name=nome_ficticio dbname="cadastro_ficticio.nome_ficticio" )',
  ' column=(type=long updatewhereclause=yes name=quantidade dbname="cadastro_ficticio.quantidade" )',
  ' column=(type=decimal(2) updatewhereclause=yes name=valor dbname="cadastro_ficticio.valor" )',
  ' column=(type=date updatewhereclause=yes name=data_ref dbname="cadastro_ficticio.data_ref" )',
  ' retrieve="SELECT nome_ficticio, quantidade, valor, data_ref FROM cadastro_ficticio" )',
  'text(band=header alignment="0" text="Nome" border="0" color="0" x="10" y="8" height="16" width="120" font.face="Arial" font.height="-10" font.weight="400" name=nome_ficticio_t visible="1" )',
  'button(band=header text="Ok" filename="" action="0" border="0" color="0" x="300" y="8" height="24" width="60" name=b_ok visible="1" font.face="Arial" font.height="-10" font.weight="400" )',
  'bitmap(band=header filename="logo_ficticio.bmp" x="380" y="4" height="30" width="30" border="0" name=p_logo visible="1" )',
  'column(band=detail id=1 alignment="0" tabsequence=10 border="0" color="0" x="10" y="4" height="16" width="150" format="[general]" name=nome_ficticio visible="1" edit.limit=20 edit.case=any edit.autoselect=yes font.face="Arial" font.height="-10" font.weight="400" )',
  'column(band=detail id=2 alignment="1" tabsequence=20 border="0" color="0" x="170" y="4" height="16" width="80" format="#,##0" name=quantidade visible="1" editmask.mask="###,##0" font.face="Arial" font.height="-10" font.weight="400" )',
  'text(band=detail alignment="0" text="Aviso" border="0" color="0~tif(nome_ficticio.protect = 1, 255, 0)" x="10" y="40" height="16" width="60" font.face="Arial" font.height="-10" font.weight="400" name=t_aviso visible="1" )',
  'groupbox(band=detail text="Grupo" border="5" color="0" x="300" y="2" height="60" width="120" name=gb_dados visible="1" font.face="Arial" font.height="-10" font.weight="400" )',
  'ellipse(band=detail x="440" y="10" height="30" width="30" brush.hatch="6" brush.color="0" pen.style="0" pen.width="1" pen.color="0" name=e_marca visible="1" )',
  'roundrectangle(band=detail x="480" y="10" height="30" width="50" brush.hatch="6" brush.color="0" pen.style="0" pen.width="1" pen.color="0" ellipseheight="10" ellipsewidth="10" name=rr_caixa visible="1" )',
  'compute(band=summary alignment="1" expression="sum(quantidade for all)" border="0" color="0" x="170" y="4" height="16" width="80" format="#,##0" name=c_total visible="1" font.face="Arial" font.height="-10" font.weight="400" )',
  'compute(band=summary alignment="1" expression="c_total * 2" border="0" color="0" x="260" y="4" height="16" width="80" format="#,##0" name=c_dobro visible="1" font.face="Arial" font.height="-10" font.weight="400" )',
  'htmltable(border="1" )',
  '',
]

export const STRUCTURE_SRD = STRUCTURE_SRD_LINES.join('\r\n')

/** Trecho de `table(...)` do documento acima, para conferir que nunca muda. */
export const STRUCTURE_TABLE = STRUCTURE_SRD_LINES.slice(7, 12).join('\r\n')

/**
 * Documento fictício da etapa 7 (Columns repetidas, Compute, formas, imagem e bandas), em
 * `units=1`. Reproduz só a **forma** das estruturas observadas numa DW real de referência, com
 * nomes, valores e expressões inventados. Cada linha cobre um caso:
 * - `situacao` (id=2) tem dois objetos visuais: `situacao` (estilo checkbox, com format) e
 *   `situacao_1` (estilo edit), na mesma banda, com posições e atributos próprios;
 * - `complemento` (id=3) não tem objeto visual;
 * - c_soma cita o campo codigo; c_dobro cita c_soma (Compute que cita Compute);
 * - t_info cita `situacao_1.visible` numa expressão (propriedade do objeto repetido);
 * - Line tracejada e colorida, Rectangle sólido, RoundRectangle com raio, Ellipse transparente;
 * - p_externa aponta para um arquivo por caminho absoluto; p_codificada tem `$$HEX$$` no
 *   filename (forma só para provar a preservação: não é imagem real);
 * - group com level 1: bandas header.1 e trailer.1 disponíveis para mudar de banda.
 */
export const REPEAT_SRD_LINES = [
  '$PBExportHeader$d_repeticao_ficticia.srd',
  'release 22;',
  'datawindow(units=1 timer_interval=0 color=16777215 processing=0 )',
  'header(height=40 color="536870912" )',
  'summary(height=30 color="536870912" )',
  'footer(height=20 color="536870912" )',
  'detail(height=120 color="536870912" )',
  'table(column=(type=long updatewhereclause=yes name=codigo dbname="registro_ficticio.codigo" )',
  ' column=(type=char(1) updatewhereclause=yes name=situacao dbname="registro_ficticio.situacao" )',
  ' column=(type=char(40) updatewhereclause=yes name=complemento dbname="registro_ficticio.complemento" )',
  ' retrieve="SELECT codigo, situacao, complemento FROM registro_ficticio" )',
  'group(level=1 header.height=20 trailer.height=16 by=("codigo" ) header.color="536870912" trailer.color="536870912" )',
  'text(band=header alignment="0" text="Registro" border="0" color="0" x="10" y="8" height="16" width="120" font.face="Arial" font.height="-10" font.weight="400" name=t_titulo visible="1" )',
  'column(band=detail id=1 alignment="1" tabsequence=10 border="0" color="0" x="10" y="4" height="16" width="60" format="[general]" name=codigo visible="1" edit.limit=0 edit.case=any edit.autoselect=yes font.face="Arial" font.height="-10" font.weight="400" )',
  'column(band=detail id=2 alignment="0" tabsequence=20 border="0" color="0" x="80" y="4" height="16" width="80" format="[general]" name=situacao visible="1" checkbox.text="Ativo" checkbox.on="S" checkbox.off="N" checkbox.scale=no checkbox.threed=yes font.face="Arial" font.height="-10" font.weight="400" )',
  'column(band=detail id=2 alignment="0" tabsequence=30 border="0" color="0" x="170" y="4" height="16" width="40" name=situacao_1 visible="1" edit.limit=1 edit.case=upper edit.autoselect=yes font.face="Arial" font.height="-10" font.weight="700" )',
  'text(band=detail alignment="0" text="Info" border="0" color="0~tif(situacao_1.visible = 1, 0, 255)" x="10" y="30" height="16" width="60" font.face="Arial" font.height="-10" font.weight="400" name=t_info visible="1" )',
  'line(band=detail x1="0" y1="60" x2="300" y2="60" name=l_traco visible="1" pen.style="1" pen.width="2" pen.color="255" background.mode="1" background.color="16777215" )',
  'rectangle(band=detail x="220" y="4" height="40" width="60" name=r_bloco visible="1" brush.hatch="6" brush.color="65280" pen.style="0" pen.width="1" pen.color="0" background.mode="1" background.color="16777215" )',
  'roundrectangle(band=detail ellipseheight="12" ellipsewidth="16" x="290" y="4" height="40" width="60" name=rr_moldura visible="1" brush.hatch="7" brush.color="16777215" pen.style="0" pen.width="1" pen.color="8421504" background.mode="1" background.color="16777215" )',
  'ellipse(band=detail x="360" y="4" height="40" width="40" name=oval_marca visible="1" brush.hatch="7" brush.color="0" pen.style="2" pen.width="1" pen.color="0" background.mode="1" background.color="16777215" )',
  'bitmap(band=header filename="C:\\imagens_ficticias\\logo_ficticio.png" x="300" y="4" height="32" width="32" border="0" name=p_externa visible="1" )',
  'bitmap(band=header filename="$$HEX2$$e900e900$$ENDHEX$$.bmp" x="340" y="4" height="32" width="32" border="0" name=p_codificada visible="1" )',
  'compute(band=summary alignment="1" expression="codigo + 1" border="0" color="0" x="10" y="4" height="16" width="80" format="[general]" name=c_soma visible="1" font.face="Arial" font.height="-10" font.weight="400" )',
  'compute(band=summary alignment="1" expression="c_soma * 2" border="0" color="0" x="100" y="4" height="16" width="80" format="[general]" name=c_dobro visible="1" font.face="Arial" font.height="-10" font.weight="400" )',
  'htmltable(border="1" )',
  '',
]

export const REPEAT_SRD = REPEAT_SRD_LINES.join('\r\n')

/** Trecho de `table(...)` do documento acima, para conferir que nunca muda. */
export const REPEAT_TABLE = REPEAT_SRD_LINES.slice(7, 11).join('\r\n')

/**
 * Documento fictício da experiência PO (0.1.0-beta.2), em `units=1` (a 100%, pixels = valores
 * nativos). Bandas no desenho: header 0–30, detail 30–180. Cada linha cobre um caso:
 * - gb_dados vem **depois** de campo_codigo e t_rotulo no arquivo: é desenhado por cima deles e
 *   cobre toda a área (10–210 × 10–110 na banda detail);
 * - c_total (Compute) fica fora do GroupBox; campo_extra não tem objeto visual;
 * - table, retrieve e htmltable são itens técnicos (fora da lista simples).
 */
export const GROUPBOX_SRD_LINES = [
  '$PBExportHeader$d_grupo_ficticio.srd',
  'release 22;',
  'datawindow(units=1 timer_interval=0 color=16777215 processing=0 )',
  'header(height=30 color="536870912" )',
  'summary(height=0 color="536870912" )',
  'footer(height=0 color="536870912" )',
  'detail(height=150 color="536870912" )',
  'table(column=(type=char(10) updatewhereclause=yes name=campo_codigo dbname="cadastro_ficticio.campo_codigo" )',
  ' column=(type=decimal(2) updatewhereclause=yes name=campo_extra dbname="cadastro_ficticio.campo_extra" )',
  ' retrieve="SELECT campo_codigo, campo_extra FROM cadastro_ficticio" )',
  'text(band=header alignment="0" text="Cadastro" border="0" color="0" x="10" y="6" height="16" width="120" font.face="Arial" font.height="-10" font.weight="400" name=t_cabecalho visible="1" )',
  'column(band=detail id=1 alignment="0" tabsequence=10 border="0" color="0" x="20" y="30" height="16" width="80" format="[general]" name=campo_codigo visible="1" edit.limit=10 font.face="Arial" font.height="-10" font.weight="400" )',
  'text(band=detail alignment="0" text="Rotulo" border="0" color="0" x="20" y="60" height="16" width="80" font.face="Arial" font.height="-10" font.weight="400" name=t_rotulo visible="1" )',
  'groupbox(band=detail text="Dados" border="5" color="0" x="10" y="10" height="100" width="200" name=gb_dados visible="1" font.face="Arial" font.height="-10" font.weight="400" )',
  'compute(band=detail alignment="1" expression="campo_codigo + 1" border="0" color="0" x="250" y="30" height="16" width="80" format="[general]" name=c_total visible="1" font.face="Arial" font.height="-10" font.weight="400" )',
  'htmltable(border="1" )',
  '',
]

export const GROUPBOX_SRD = GROUPBOX_SRD_LINES.join('\r\n')

/** Só bandas, `table(...)` e nenhum controle: criação toda por modelo sintético. */
export const EMPTY_LAYOUT_SRD = [
  'release 22;',
  'datawindow(units=1 timer_interval=0 color=16777215 processing=0 )',
  'header(height=40 color="536870912" )',
  'summary(height=0 color="536870912" )',
  'footer(height=0 color="536870912" )',
  'detail(height=100 color="536870912" )',
  'table(column=(type=long updatewhereclause=yes name=campo_unico dbname="tabela_ficticia.campo_unico" )',
  ' retrieve="SELECT campo_unico FROM tabela_ficticia" )',
  'htmltable(border="1" )',
  '',
].join('\r\n')
