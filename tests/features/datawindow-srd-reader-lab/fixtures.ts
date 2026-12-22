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
