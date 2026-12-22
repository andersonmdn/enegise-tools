import { describe, expect, it } from 'vitest'
import { parse, print } from '@/features/datawindow-editor/syntax'
import {
  checkRaw,
  decodeConditional,
  decodeText,
  encodeConditional,
  encodeInteger,
  encodeRaw,
  encodeText,
  isFaithfulText,
} from '@/features/datawindow-srd-reader-lab/edit/codecs'
import { applyEdits, diffTrees, replaceValues, type AttrEdit } from '@/features/datawindow-srd-reader-lab/edit/tree-edit'
import { LAB_SRD } from '../fixtures'

/** Primeira instrução com o atributo `name` igual a `name`, e a posição de `attr` nela. */
function refOf(text: string, name: string, attr: string) {
  const tree = parse(text)
  const item = tree.items.find((candidate) => candidate.body.kind === 'attrs' && candidate.body.attrs.some((a) => a.name === 'name' && a.raw === name))!
  const attrs = item.body.kind === 'attrs' ? item.body.attrs : []
  const attrIndex = attrs.findIndex((a) => a.name === attr)
  return { tree, ref: { itemKey: item.key, attrIndex }, raw: attrs[attrIndex].raw }
}

describe('edição localizada na árvore', () => {
  it('troca só o valor: o texto impresso difere do original exatamente ali', () => {
    const { tree, ref, raw } = refOf(LAB_SRD, 't_nome', 'x')
    const edit: AttrEdit = { ref, name: 'x', before: raw, after: '"150"' }
    const edited = applyEdits(tree, [edit], 'after')
    const text = print(edited)
    expect(text).toBe(LAB_SRD.replace('x="10" y="8"', 'x="150" y="8"'))
    // A árvore original não muda; instruções não tocadas são as mesmas referências.
    expect(print(tree)).toBe(LAB_SRD)
    expect(edited.items.filter((item, index) => item !== tree.items[index])).toHaveLength(1)
  })

  it('desfazer devolve o texto original, byte a byte', () => {
    const { tree, ref, raw } = refOf(LAB_SRD, 't_nome', 'text')
    const edits: AttrEdit[] = [{ ref, name: 'text', before: raw, after: '"Novo"' }]
    const back = applyEdits(applyEdits(tree, edits, 'after'), edits, 'before')
    expect(print(back)).toBe(LAB_SRD)
  })

  it('recusa aplicar sobre um valor diferente do esperado', () => {
    const { tree, ref } = refOf(LAB_SRD, 't_nome', 'x')
    expect(() => applyEdits(tree, [{ ref, name: 'x', before: '"999"', after: '"1"' }], 'after')).toThrow(/diferente do esperado/)
    expect(() => applyEdits(tree, [{ ref, name: 'y', before: '"10"', after: '"1"' }], 'after')).toThrow(/não encontrado/)
  })

  it('compara árvores: lista os valores alterados e recusa mudança de estrutura', () => {
    const { tree, ref, raw } = refOf(LAB_SRD, 't_nome', 'width')
    const edited = applyEdits(tree, [{ ref, name: 'width', before: raw, after: '"300"' }], 'after')
    const diff = diffTrees(tree, edited)
    expect(diff.ok && diff.diffs.map((d) => [d.name, d.before, d.after])).toEqual([['width', '"120"', '"300"']])
    if (diff.ok) expect(replaceValues(LAB_SRD, diff.diffs)).toBe(print(edited))

    const other = parse(LAB_SRD.replace('text(band=header', 'text(band=header '))
    expect(diffTrees(tree, other)).toMatchObject({ ok: false })
    expect(diffTrees(tree, parse(LAB_SRD.replace('htmltable(border="1" )\r\n', '')))).toMatchObject({ ok: false })
  })
})

describe('conversão de valores', () => {
  it('inteiro mantém a forma do original e recusa o que não é inteiro', () => {
    expect(encodeInteger(' 150 ', '"10"')).toEqual({ ok: true, raw: '"150"' })
    expect(encodeInteger('-5', '10')).toEqual({ ok: true, raw: '-5' })
    expect(encodeInteger('1.5', '"10"')).toMatchObject({ ok: false })
    expect(encodeInteger('10px', '"10"')).toMatchObject({ ok: false })
  })

  it('texto: aspas, til, acentos e quebras de linha com o escape do próprio valor', () => {
    expect(encodeText('Preço "à vista" ~ total', '"x"')).toEqual({ ok: true, raw: '"Preço ~"à vista~" ~~ total"' })
    expect(encodeText('a\nb', '"x"')).toEqual({ ok: true, raw: '"a~r~nb"' })
    expect(encodeText('a\nb', '"um~nlinha"')).toEqual({ ok: true, raw: '"a~nb"' })
    expect(encodeText('a\tb', '"x"')).toMatchObject({ ok: false })
    expect(decodeText('"Preço ~"à vista~" ~~ total"')).toBe('Preço "à vista" ~ total')
  })

  it('editor tipado só quando a ida e volta é fiel', () => {
    expect(isFaithfulText('"Nome ~"cliente~""')).toBe(true)
    expect(isFaithfulText('"linha~r~noutra"')).toBe(true)
    // `~h41` e `~'` não voltam iguais: o valor é editado como bruto.
    expect(isFaithfulText('"A~h41"')).toBe(false)
    expect(isFaithfulText('"d~\'água"')).toBe(false)
    expect(isFaithfulText('literal')).toBe(false)
  })

  it('valor padrão e expressão ficam como texto, sem avaliação', () => {
    const raw = '"0~tif(estado=~"A~", 1, 0)"'
    expect(decodeConditional(raw)).toEqual({ defaultValue: '0', expression: 'if(estado="A", 1, 0)' })
    expect(encodeConditional({ defaultValue: '1', expression: 'if(estado="B", 1, 0)' }, raw)).toEqual({
      ok: true,
      raw: '"1~tif(estado=~"B~", 1, 0)"',
    })
  })

  it('o parser confere o valor bruto: não fecha a instrução nem cria atributos', () => {
    expect(checkRaw('x', '"10"')).toMatchObject({ ok: true })
    expect(checkRaw('text', '"a" y="1"')).toMatchObject({ ok: false })
    expect(checkRaw('text', '"sem fim')).toMatchObject({ ok: false })
    expect(checkRaw('x', '1)')).toMatchObject({ ok: false })
    expect(checkRaw('x', '')).toMatchObject({ ok: false })
    expect(encodeRaw('"a\nb"', '\r\n')).toEqual({ ok: true, raw: '"a\r\nb"' })
    expect(encodeRaw('"a\nb"', null)).toMatchObject({ ok: false })
  })
})
