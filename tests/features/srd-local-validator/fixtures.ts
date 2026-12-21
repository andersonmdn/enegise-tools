/**
 * SRD escrito à mão e inteiramente fictício. Os nomes com `SEGREDO_` servem para provar que
 * nenhum conteúdo do texto aparece no resultado, na tela, em logs ou fora do navegador.
 */
export const VALID_SRD = [
  '$PBExportHeader$d_ficticio.srd',
  'release 22;',
  'datawindow(units=0 color=16777215 processing=0 )',
  'header(height=80 color="536870912" )',
  'detail(height=88 color="536870912" )',
  'table(column=(type=char(10) name=SEGREDO_COLUNA dbname="SEGREDO_TABELA.SEGREDO_COLUNA" )',
  ' retrieve="SELECT ~"SEGREDO_COLUNA~" FROM ~"SEGREDO_TABELA~"" )',
  'text(band=header alignment="2" text="SEGREDO_ROTULO" x="5" y="8" )',
  'column(band=detail id=1 x="5" y="4" )',
  'data("SEGREDO_VALOR",null,)',
  '',
].join('\r\n')

/** Contagens esperadas para VALID_SRD. */
export const VALID_COUNTS = {
  // $PBExportHeader$, release, datawindow, header, detail, table, text, column, data
  statements: 9,
  // $PBExportHeader$, release, data(...)
  rawStatements: 3,
  // datawindow 3 + header 2 + detail 2 + table 2 + text 5 + column 4
  attributes: 18,
}

/** Atributo sem `=`: o parser procura o "=" e recusa o ")" da linha 3, coluna 36. */
export const INVALID_SRD = ['release 22;', 'header(height=80 )', 'text(band=header SEGREDO_SEM_IGUAL )'].join(
  '\n',
)
export const INVALID_POSITION = { line: 3, column: 36 }

export const SECRET = 'SEGREDO_'
