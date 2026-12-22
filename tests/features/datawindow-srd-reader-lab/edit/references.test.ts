import { describe, expect, it } from 'vitest'
import { parse, type SrdTree } from '@/features/datawindow-editor/syntax'
import {
  referencesIn,
  removalImpact,
  scanReferences,
  tokenize,
} from '@/features/datawindow-srd-reader-lab/edit/references'
import { compareTrees, nameOf, removeItems } from '@/features/datawindow-srd-reader-lab/edit/structure'
import { LAB_SRD, STRUCTURE_SRD } from '../fixtures'

const keyOf = (tree: SrdTree, name: string) => tree.items.find((item) => nameOf(item) === name)!.key

describe('análise léxica de expressões (sem avaliação)', () => {
  it('divide identificadores, textos, números e símbolos; ~ escapa dentro de textos', () => {
    expect(tokenize("if(a.x > 10, 'o~'k', b)")).toEqual([
      { kind: 'ident', text: 'if' },
      { kind: 'symbol', text: '(' },
      { kind: 'ident', text: 'a' },
      { kind: 'symbol', text: '.' },
      { kind: 'ident', text: 'x' },
      { kind: 'symbol', text: '>' },
      { kind: 'number', text: '10' },
      { kind: 'symbol', text: ',' },
      { kind: 'string', text: "o'k" },
      { kind: 'symbol', text: ',' },
      { kind: 'ident', text: 'b' },
      { kind: 'symbol', text: ')' },
    ])
  })

  it('texto sem fechar torna a expressão não verificável', () => {
    expect(tokenize('a + "sem fim')).toBeNull()
  })

  it('classifica as citações do nome', () => {
    const kinds = (expression: string) => referencesIn(tokenize(expression)!, 'campo')
    expect(kinds('sum(campo for all)')).toEqual(['value'])
    expect(kinds('campo.protect = 1')).toEqual(['property'])
    expect(kinds('outro.campo + 1')).toEqual([])
    expect(kinds('campo(1)')).toEqual([])
    expect(kinds("describe('campo.x')")).toEqual(['text'])
    expect(kinds('CAMPO * 2')).toEqual(['value'])
    expect(kinds('campo_2 + campos')).toEqual([])
  })
})

describe('referências conhecidas no documento', () => {
  const tree = parse(STRUCTURE_SRD)

  it('encontra Compute, expressões ~t e ignora a própria instrução e table(...)', () => {
    const total = scanReferences(tree, 'c_total')
    expect(total.references).toMatchObject([{ keyword: 'compute', ownerName: 'c_dobro', attr: 'expression', kind: 'value' }])
    const nome = scanReferences(tree, 'nome_ficticio')
    // A SQL de table cita o nome, mas table(...) não é analisada (RN-07).
    expect(nome.references).toMatchObject([{ keyword: 'text', ownerName: 't_aviso', attr: 'color', kind: 'property' }])
    expect(scanReferences(tree, 'c_dobro').references).toEqual([])
  })

  it('lista de agrupamento (group by) conta como citação do nome da coluna', () => {
    const lab = parse(LAB_SRD)
    expect(scanReferences(lab, 'codigo').references.map((reference) => reference.kind)).toEqual(expect.arrayContaining(['list', 'value']))
  })

  it('expressão que não pode ser dividida é contada como não verificada', () => {
    const odd = parse('detail(height=10 )\r\ncompute(band=detail expression="~"aberto" x="1" y="1" height="1" width="1" name=c_x )')
    expect(scanReferences(odd, 'qualquer').unverified).toHaveLength(1)
  })
})

describe('impacto da exclusão', () => {
  const tree = parse(STRUCTURE_SRD)

  it('bloqueia Compute citado por outro Compute, com o motivo', () => {
    const impact = removalImpact(tree, [keyOf(tree, 'c_total')])
    expect(impact.blocked).toMatch(/compute c_total é citado por compute c_dobro \(expression\)/)
  })

  it('bloqueia Column cuja propriedade é citada; só avisa quando a citação é ao valor do dado', () => {
    expect(removalImpact(tree, [keyOf(tree, 'nome_ficticio')]).blocked).toMatch(/nome\.propriedade/)
    const quantidade = removalImpact(tree, [keyOf(tree, 'quantidade')])
    expect(quantidade.blocked).toBeNull()
    expect(quantidade.warnings[0]).toMatch(/a definição continua em table/)
  })

  it('remover juntos o citado e quem cita é permitido', () => {
    expect(removalImpact(tree, [keyOf(tree, 'c_total'), keyOf(tree, 'c_dobro')])).toEqual({ blocked: null, warnings: [] })
  })

  it('a exportação também recusa uma remoção que quebra referência', () => {
    // removeItems só confere o tipo; a conferência de referências fica em compareTrees.
    const working = removeItems(tree, [keyOf(tree, 'c_total')])
    const comparison = compareTrees(tree, working)
    expect(comparison).toMatchObject({ ok: false, reason: expect.stringMatching(/c_total foi removido, mas é citado/) })
  })
})
