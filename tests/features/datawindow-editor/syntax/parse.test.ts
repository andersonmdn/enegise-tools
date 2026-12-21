// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parse, type SrdAttr, type SrdItem } from '@/features/datawindow-editor/syntax'

function only(source: string): SrdItem {
  const { items } = parse(source)
  expect(items).toHaveLength(1)
  return items[0]
}

function attrsOf(item: SrdItem): readonly SrdAttr[] {
  if (item.body.kind !== 'attrs') throw new Error(`${item.keyword} não tem atributos`)
  return item.body.attrs
}

const pairs = (item: SrdItem) => attrsOf(item).map((attr) => [attr.name, attr.raw])
const keywords = (source: string) => parse(source).items.map((item) => item.keyword)

describe('parse: instruções', () => {
  it('lê uma instrução simples com todas as partes do texto', () => {
    expect(parse(' text(band=detail x="73" )\r\n')).toEqual({
      items: [
        {
          key: 'i0',
          lead: ' ',
          keyword: 'text',
          body: {
            kind: 'attrs',
            open: '(',
            attrs: [
              { lead: '', name: 'band', separator: '=', raw: 'detail' },
              { lead: ' ', name: 'x', separator: '=', raw: '"73"' },
            ],
            close: ' )',
          },
        },
      ],
      tail: '\r\n',
    })
  })

  it('mantém a ordem e dá uma identidade única a cada instrução', () => {
    const { items } = parse('text(a=1)\ntext(a=1)\ncolumn(a=1)')
    expect(items.map((item) => item.keyword)).toEqual(['text', 'text', 'column'])
    expect(new Set(items.map((item) => item.key)).size).toBe(3)
  })

  it('lê duas instruções na mesma linha, com ou sem espaço', () => {
    expect(keywords('header(height=1) detail(height=2)footer(height=3)')).toEqual([
      'header',
      'detail',
      'footer',
    ])
  })

  it('aceita instrução sem atributos', () => {
    expect(only('jsgen( )').body).toEqual({ kind: 'attrs', open: '(', attrs: [], close: ' )' })
  })

  it('aceita espaço antes do parêntese', () => {
    expect(only('text (x=1)').body).toMatchObject({ open: ' (' })
  })

  it('preserva instrução e atributo desconhecidos, com maiúsculas', () => {
    const item = only('Novidade.Futura(Coisa.Nova_2="1" outra=sim)')
    expect(item.keyword).toBe('Novidade.Futura')
    expect(pairs(item)).toEqual([
      ['Coisa.Nova_2', '"1"'],
      ['outra', 'sim'],
    ])
  })

  it('preserva atributos repetidos', () => {
    expect(pairs(only('table(column=(a=1) column=(a=2))'))).toEqual([
      ['column', '(a=1)'],
      ['column', '(a=2)'],
    ])
  })

  it.each([
    'data(1,"a)",null, 2)',
    'data(null, "x")',
    'data(null)',
    'data("a" "b")',
    'data((1),2)',
    // Forma vista em arquivos exportados: valores separados só por espaço
    'data(null null null ) ',
    'data( null "a)" 1 )',
    'data(null\r\nnull)',
  ])(
    'guarda valores posicionais sem interpretar: %s',
    (source) => {
      expect(only(source)).toMatchObject({
        keyword: 'data',
        body: { kind: 'raw', text: source.trimEnd().slice('data'.length) },
      })
    },
  )

  it('um atributo chamado null continua sendo atributo', () => {
    expect(pairs(only('x(null=1 null = 2)'))).toEqual([
      ['null', '1'],
      ['null', '2'],
    ])
  })
})

describe('parse: instruções especiais', () => {
  it('lê release até o ponto e vírgula', () => {
    const { items } = parse('release 22;\r\ntext(x=1)')
    expect(items[0]).toMatchObject({ keyword: 'release', body: { kind: 'raw', text: ' 22;' } })
    expect(items[1]).toMatchObject({ lead: '\r\n', keyword: 'text' })
  })

  // Formas vistas em arquivos exportados: inteiro ou inteiro com parte decimal
  it.each(['5', '9', '10', '10.5', '11.5', '12.5', '12.6', '17', '19', '22', '25'])(
    'aceita a versão %s em release',
    (version) => {
      expect(only(`release ${version};`)).toMatchObject({
        keyword: 'release',
        body: { kind: 'raw', text: ` ${version};` },
      })
    },
  )

  it.each(['\n', '\r\n'])('lê linhas $PBExport inteiras, sem a quebra %j', (eol) => {
    const source = [
      '$PBExportHeader$d_exemplo.srd',
      '$PBExportComments$Lista (fictícia) com "aspas e text(',
      'release 22;',
    ].join(eol)
    expect(parse(source).items).toMatchObject([
      { keyword: '$PBExportHeader$', body: { kind: 'raw', text: 'd_exemplo.srd' } },
      {
        lead: eol,
        keyword: '$PBExportComments$',
        body: { kind: 'raw', text: 'Lista (fictícia) com "aspas e text(' },
      },
      { lead: eol, keyword: 'release' },
    ])
  })

  it('lê o cabeçalho HEXASCII, que começa com HA', () => {
    const source =
      'HA$PBExportHeader$d_exemplo.srd\r\n$PBExportComments$$$HEX1$$e700$$ENDHEX$$\r\nrelease 12.5;'
    expect(parse(source).items).toMatchObject([
      { lead: '', keyword: 'HA$PBExportHeader$', body: { kind: 'raw', text: 'd_exemplo.srd' } },
      { keyword: '$PBExportComments$', body: { kind: 'raw', text: '$$HEX1$$e700$$ENDHEX$$' } },
      { keyword: 'release' },
    ])
  })

  it('uma instrução chamada HA não é confundida com o cabeçalho', () => {
    expect(only('HA(x=1)').keyword).toBe('HA')
  })

  it('aceita comentário de exportação vazio', () => {
    expect(only('$PBExportComments$').body).toEqual({ kind: 'raw', text: '' })
  })
})

describe('parse: valores', () => {
  it.each([
    ['aspas escapadas', '"diz ~"oi~" aqui"'],
    ['til escapado antes da aspa final', '"fim ~~"'],
    ['dois tils e aspa escapada', '"a ~~~" b"'],
    ['quatro tils', '"~~~~"'],
    ['outros escapes do DataWindow', '"a~tb~r~nc~h41"'],
    ['vazio', '""'],
    ['parênteses soltos no texto', '"a ) b ( c"'],
    ['sinal de igual no texto', '"x=1 y=2"'],
    ['apóstrofo', `"d'água"`],
    ['expressão', `"0~tif(a = 'x', 1, 0)"`],
    ['acentos e $$HEX$$', '"ção $$HEX1$$e700$$ENDHEX$$ 😀"'],
    ['várias linhas CRLF', '"linha 1\r\n\r\n  linha 2"'],
    ['várias linhas LF', '"linha 1\nlinha 2"'],
    ['sem aspas', 'yes'],
    ['sem aspas, com parênteses', 'char(10)'],
    ['número negativo', '-10'],
    ['banda com colchetes', 'header[2]'],
    ['lista', '(("ra_a", string),("ra_(b", number))'],
    ['aninhado em várias linhas', '(type=decimal(2) name=a\r\n dbname="t.)a" )'],
  ])('lê valor e para no lugar certo: %s', (_name, raw) => {
    expect(pairs(only(`text(v=${raw} depois="1")`))).toEqual([
      ['v', raw],
      ['depois', '"1"'],
    ])
    expect(pairs(only(`text(v=${raw})`))).toEqual([['v', raw]])
  })

  it('preserva espaços e tabulações em volta de cada parte', () => {
    const item = only('text(\t x = "1"  y\t=2\r\n\tz=  3 \t)')
    expect(item.body).toEqual({
      kind: 'attrs',
      open: '(',
      attrs: [
        { lead: '\t ', name: 'x', separator: ' = ', raw: '"1"' },
        { lead: '  ', name: 'y', separator: '\t=', raw: '2' },
        { lead: '\r\n\t', name: 'z', separator: '=  ', raw: '3' },
      ],
      close: ' \t)',
    })
  })

  it('termina o valor na aspa ou no parêntese que o fecha, mesmo sem espaço depois', () => {
    expect(pairs(only('text(a="1"b=(2)c=3)'))).toEqual([
      ['a', '"1"'],
      ['b', '(2)'],
      ['c', '3'],
    ])
  })

  it('não interpreta como instrução o que parece SRD dentro da SQL', () => {
    const raw = `"${[
      'SELECT ~"EX~".~"A~", text(b), column(c)',
      'text(band=detail x=~"73~")',
      'release 22;',
      '$PBExportHeader$x.srd',
      'FROM exemplo WHERE (a = :ra_a',
    ].join('\r\n')}"`
    const source = `table(column=(type=long name=a ) retrieve=${raw} update="exemplo" )\r\ntext(x=1)`
    const { items } = parse(source)
    expect(items.map((item) => item.keyword)).toEqual(['table', 'text'])
    expect(pairs(items[0])).toEqual([
      ['column', '(type=long name=a )'],
      ['retrieve', raw],
      ['update', '"exemplo"'],
    ])
  })

  it('suporta aninhamento muito profundo', () => {
    const raw = '('.repeat(50_000) + ')'.repeat(50_000)
    expect(pairs(only(`x(a=${raw})`))).toEqual([['a', raw]])
  })
})
