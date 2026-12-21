// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parse, SrdSyntaxError } from '@/features/datawindow-editor/syntax'

function errorOf(source: string): SrdSyntaxError {
  try {
    parse(source)
  } catch (error) {
    if (error instanceof SrdSyntaxError) return error
    throw error
  }
  throw new Error('o texto foi aceito')
}

describe('parse: erros com linha e coluna', () => {
  it.each<[string, string, number, number, RegExp]>([
    ['vazio', '', 1, 1, /vazio/],
    ['só espaços', ' \r\n\t', 1, 1, /vazio/],
    ['outro tipo de arquivo: texto', 'Olá, mundo', 1, 3, /"á" inesperado/],
    ['outro tipo de arquivo: JSON', '{ "a": 1 }', 1, 1, /inesperado/],
    ['outro tipo de arquivo: SQL', 'SELECT a FROM b', 1, 8, /"\("/],
    ['outro tipo de arquivo: script', 'foo("a");', 1, 9, /inesperado/],
    ['bytes UTF-16 lidos como texto', 'r\0e\0', 1, 2, /U\+0000/],
    ['BOM, que a camada de arquivos deve retirar', '\uFEFFrelease 22;', 1, 1, /U\+FEFF/],
    ['palavra sem corpo no fim', 'release 22;\ntext', 2, 5, /"\("/],
    ['truncado entre atributos', 'release 22;\r\ntext(x="1" ', 2, 5, /parêntese.*não fechado/i],
    ['truncado logo após abrir', 'text(', 1, 5, /parêntese.*não fechado/i],
    ['truncado no nome', 'text(x="1" ba', 1, 5, /parêntese.*não fechado/i],
    ['truncado no separador', 'text(x=', 1, 5, /parêntese.*não fechado/i],
    ['truncado em valor sem aspas', 'text(x=1', 1, 5, /parêntese.*não fechado/i],
    ['truncado em valor aninhado', 'table(\n column=(type=char(10)', 2, 9, /parêntese.*não fechado/i],
    ['truncado em parêntese interno', 'table(\n column=(type=char(10', 2, 19, /parêntese.*não fechado/i],
    ['truncado em valores posicionais', 'data(1, 2', 1, 5, /parêntese.*não fechado/i],
    ['aspas não fechadas', 'text(x="1"\r\n y="abc )\r\n', 2, 4, /aspas/i],
    ['aspas não fechadas, com til antes da última', 'text(x="abc~")', 1, 8, /aspas/i],
    ['aspas não fechadas, com til no fim', 'text(x="abc~', 1, 8, /aspas/i],
    ['aspas não fechadas em aninhado', 'table(a=(b="c) )', 1, 12, /aspas/i],
    ['parêntese a mais', 'text(x=1))', 1, 10, /sem abertura/],
    ['parêntese a menos', 'text(x=1\ncolumn(y=2)', 2, 7, /"="/],
    ['atributo sem "="', 'text(x=1 visible)', 1, 17, /"="/],
    ['atributo sem valor antes do fim', 'text(x= )', 1, 9, /valor/],
    ['atributo sem valor antes de outro', 'text(x= y="1")', 1, 10, /valor/],
    ['atributo sem nome', 'text(="1")', 1, 6, /nome/],
    ['aspa esquecida no meio', 'text(x="10 y="20" z="1")', 1, 15, /nome/],
    ['release sem ponto e vírgula', 'release 22\r\ntext(x="a;b")', 2, 1, /";"/],
    ['release sem número', 'release ;', 1, 9, /número/],
    ['release truncado', 'release 22', 1, 11, /";"/],
    ['release só com ponto', 'release .;', 1, 9, /número/],
    ['release sem parte inteira', 'release .5;', 1, 9, /número/],
    ['release com ponto no fim', 'release 22.;', 1, 12, /dígito/],
    ['release com dois pontos seguidos', 'release 22..;', 1, 12, /dígito/],
    ['release truncado depois do ponto', 'release 22.', 1, 12, /dígito/],
    ['release com três partes', 'release 12.5.1;', 1, 13, /";"/],
    ['release com dois números', 'release 22 5;', 1, 12, /";"/],
    ['release com sinal', 'release -22;', 1, 9, /número/],
    ['release com letra', 'release 22a;', 1, 11, /";"/],
    ['HA antes de outra linha de exportação', 'HA$PBExportComments$x', 1, 3, /"\("/],
    ['HA em minúsculas', 'ha$PBExportHeader$x', 1, 3, /"\("/],
    ['null seguido de valores, truncado', 'data(null null', 1, 5, /parêntese.*não fechado/i],
    ['dois nomes sem "=" não são valores', 'text(visible x=1)', 1, 14, /"="/],
    ['nome isolado não é valor', 'text(visible)', 1, 13, /"="/],
    ['nome isolado não é valor, em outra instrução', 'column(nome)', 1, 12, /"="/],
    ['nome isolado com espaços não é valor', 'data( nome )', 1, 12, /"="/],
    ['cifrão que não é de exportação', 'text(x=1)\n$abc', 2, 1, /\$/],
  ])('%s', (_name, source, line, column, message) => {
    const error = errorOf(source)
    expect({ line: error.line, column: error.column }).toEqual({ line, column })
    expect(error.message).toMatch(message)
    expect(error.message).toContain(`Linha ${line}, coluna ${column}`)
  })

  it.each([
    ['LF', '\n'],
    ['CRLF', '\r\n'],
    ['CR', '\r'],
  ])('conta linhas com %s, inclusive dentro de texto', (_name, eol) => {
    const error = errorOf(`release 22;${eol}${eol}text(x="a${eol}b")${eol}  ?`)
    expect([error.line, error.column]).toEqual([5, 3])
  })

  it('conta colunas em unidades UTF-16: um emoji ocupa duas', () => {
    expect(errorOf('text(x="é" ?)').column).toBe(12)
    expect(errorOf('text(x="😀" ?)').column).toBe(13)
  })

  it('não mostra o conteúdo do arquivo na mensagem', () => {
    expect(errorOf('table(retrieve="SELECT segredo').message).not.toContain('segredo')
  })
})
