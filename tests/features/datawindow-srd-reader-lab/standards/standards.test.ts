import { describe, expect, it } from 'vitest'
import { parse, print, type SrdTree } from '@/features/datawindow-editor/syntax'
import { replaceEditFamily, tableColumnAttr, writeTableColumnAttr } from '@/features/datawindow-srd-reader-lab/edit/column-spec'
import { prepareExport } from '@/features/datawindow-srd-reader-lab/edit/export'
import { compareTrees, createControl, patchItems, writeAttr } from '@/features/datawindow-srd-reader-lab/edit/structure'
import { adaptTree } from '@/features/datawindow-srd-reader-lab/model/adapt'
import { countLineEndings, decodeSrdBytes } from '@/features/datawindow-srd-reader-lab/read/decode'
import { analyze, isSafe, NO_DECISIONS, type Decisions, type Finding, type StandardsReport } from '@/features/datawindow-srd-reader-lab/standards/analyze'
import { applyChanges, standardizeNewColumn, withPreflight } from '@/features/datawindow-srd-reader-lab/standards/apply'
import { dataKindOf } from '@/features/datawindow-srd-reader-lab/standards/classify'
import { checkMessage, encodeMessage } from '@/features/datawindow-srd-reader-lab/standards/validation'
import { DEMO_PROFILE, parseProfileText, profileToJson, readProfile } from '@/features/datawindow-srd-reader-lab/standards/profile'
import { STANDARDS_SRD, TEST_PROFILE, TEST_PROFILE_INPUT } from './fixtures'

/**
 * Padrões de DataWindow (motor): cenários A a H do pedido, sobre o SRD fictício `STANDARDS_SRD` e
 * o perfil sintético `TEST_PROFILE`. Cada cenário com alteração termina exportando e relendo.
 */

const original = parse(STANDARDS_SRD)

function minter() {
  let n = 0
  return () => `n${++n}`
}

function run(tree: SrdTree, decisions: Decisions = NO_DECISIONS, onlyColumn: string | null = null): StandardsReport {
  return analyze({ document: adaptTree(tree, print(tree)), tree, profile: TEST_PROFILE, decisions, onlyColumn })
}

function column(report: StandardsReport, name: string) {
  return report.columns.find((item) => item.element.name === name)!
}

function rule(findings: readonly Finding[], ruleId: string): Finding {
  const found = findings.find((item) => item.ruleId === ruleId)
  if (!found) throw new Error(`regra ${ruleId} ausente`)
  return found
}

/** Aplica as constatações seguras (com conferência prévia) numa operação. */
function applySafe(tree: SrdTree, findings: readonly Finding[]): SrdTree {
  const safe = withPreflight(findings, tree, original).filter(isSafe)
  return applyChanges(tree, safe.map((item) => item.change!), minter(), original)
}

/** Exporta, decodifica os bytes e relê: o que o usuário reimportaria. */
function exportAndReload(working: SrdTree): SrdTree {
  const result = prepareExport({ text: STANDARDS_SRD, tree: original, encoding: 'utf-8', bom: false, lineEndings: countLineEndings(STANDARDS_SRD) }, working)
  if (!result.ok) throw new Error(result.reason)
  const decoded = decodeSrdBytes(result.bytes)
  if (!decoded.ok) throw new Error('decodificação')
  expect(decoded.text.includes('\r\n')).toBe(true)
  expect(decoded.text.replace(/\r\n/g, '').includes('\n')).toBe(false)
  return parse(decoded.text)
}

const string = (extra: object = {}): Decisions => ({ fields: { descricao: { category: 'string', nullable: 'not-null', tag: 'Descrição do item', validation: { templateId: 'com-conteudo', params: {} }, messageTemplateId: 'invalido', ...extra } } })

describe('Cenário A: análise de padrões', () => {
  it('classifica, aponta divergências e não altera o documento', () => {
    const tree = parse(STANDARDS_SRD)
    const before = print(tree)
    const report = run(tree)
    expect(print(tree)).toBe(before)
    expect(report.summary.columns).toBe(7)
    // Data por tipo; Sexo com values continua sem categoria (nada pelo nome ou pelos valores).
    expect(column(report, 'nascimento').classification).toMatchObject({ category: 'date', origin: 'type' })
    expect(column(report, 'sexo').classification.category).toBeNull()
    expect(column(report, 'valor').classification.category).toBeNull()
    expect(rule(column(report, 'valor').findings, 'column-style').needs).toEqual(['category'])
    // Regras gerais
    expect(rule(column(report, 'descricao').findings, 'column-background')).toMatchObject({ status: 'divergente', recommendedRaw: '"222"' })
    expect(rule(column(report, 'codigo').findings, 'column-background')).toMatchObject({ status: 'divergente', recommendedRaw: '"333"' })
    expect(rule(column(report, 'valor').findings, 'column-alignment')).toMatchObject({ status: 'divergente', recommendedRaw: '"1"' })
    expect(rule(column(report, 'codigo').findings, 'column-alignment').status).toBe('conforme')
    expect(rule(column(report, 'descricao').findings, 'column-tag')).toMatchObject({ status: 'requer-informacao', needs: ['tag'] })
    // Validação existente preservada; codigo não editável.
    expect(rule(column(report, 'codigo').findings, 'column-validation').status).toBe('conforme')
    expect(report.general.find((item) => item.ruleId === 'dw-color')).toMatchObject({ status: 'divergente' })
    expect(report.general.find((item) => item.ruleId === 'text-border')).toMatchObject({ status: 'requer-informacao', needs: ['presentation'] })
    expect(report.summary.divergentes).toBe(7)
  })

  it('a borda dos Texts segue o estilo informado (FreeForm ou Tabular)', () => {
    const freeform = run(original, { presentation: 'freeform', fields: {} })
    expect(freeform.general.find((item) => item.ruleId === 'text-border')).toMatchObject({ status: 'divergente', recommendedRaw: '"4"' })
    const tabular = run(original, { presentation: 'tabular', fields: {} })
    expect(tabular.general.find((item) => item.ruleId === 'text-border')).toMatchObject({ recommendedRaw: '"1"' })
  })
})

describe('Cenário B: adequação de uma Column', () => {
  it('aplica, desfaz pela árvore anterior, exporta e relê com as propriedades conformes', () => {
    const decisions = string()
    const report = run(original, decisions, 'descricao')
    const target = column(report, 'descricao')
    expect(rule(target.findings, 'column-limit')).toMatchObject({ status: 'divergente', recommendedRaw: '30', reason: expect.stringContaining('char(30)') })
    expect(rule(target.findings, 'prop:edit.case')).toMatchObject({ status: 'divergente', recommended: 'lower' })
    const working = applySafe(original, target.findings)
    expect(original).not.toBe(working)
    // Desfazer = voltar à árvore anterior (o editor guarda before/after); refazer = a mesma árvore.
    expect(print(original)).toBe(STANDARDS_SRD)
    const reloaded = exportAndReload(working)
    const after = column(run(reloaded, decisions, 'descricao'), 'descricao')
    for (const id of ['column-background', 'column-border', 'column-tag', 'column-limit', 'column-required', 'prop:edit.case', 'prop:edit.focusrectangle', 'column-validation', 'column-message']) {
      expect(rule(after.findings, id).status, id).toBe('conforme')
    }
    expect(tableColumnAttr(reloaded, 1, 'validation')).toBe('"len(gettext()) > 0"')
    expect(tableColumnAttr(reloaded, 1, 'validationmsg')).toBe(`"'Descrição do item não é um valor aceito'"`)
    // O SQL e as demais definições não mudaram.
    const text = print(reloaded)
    expect(text).toContain(' retrieve="SELECT descricao, valor, ativo, categoria, nascimento, sexo, codigo FROM tabela_ficticia" )')
    expect(text).toContain('column=(type=char(30) updatewhereclause=yes name=descricao dbname="tabela_ficticia.descricao"')
  })

  it('o complemento F2 só entra com configuração explícita', () => {
    const without = rule(column(run(original, string(), 'descricao'), 'descricao').findings, 'column-tag')
    expect(without.recommended).toBe('Descrição do item')
    const withF2 = rule(column(run(original, string({ f2: 'itens' }), 'descricao'), 'descricao').findings, 'column-tag')
    expect(withF2.recommended).toBe('Descrição do item (F2: itens)')
  })

  it('preserva maiúsculas/minúsculas quando há exceção', () => {
    const report = column(run(original, string({ preserveCase: true }), 'descricao'), 'descricao')
    expect(rule(report.findings, 'prop:edit.case').status).toBe('nao-aplicavel')
  })
})

describe('Cenário C: CheckBox', () => {
  const decisions: Decisions = { fields: { ativo: { category: 'yes-no', checkbox: { on: 'S', off: 'N' }, initial: 'N', nullable: 'not-null', tag: 'Ativo', message: 'Ativo recusado' } } }

  it('troca o estilo recriando a Column, grava o valor inicial e relê como CheckBox', () => {
    const target = column(run(original, decisions, 'ativo'), 'ativo')
    const style = rule(target.findings, 'column-style')
    expect(style).toMatchObject({ status: 'divergente', recommended: 'CheckBox' })
    expect(style.recommendedRaw).toBe('checkbox.scale=yes checkbox.on="S" checkbox.off="N"')
    expect(rule(target.findings, 'column-initial')).toMatchObject({ status: 'divergente', recommendedRaw: '"N"' })
    const working = applySafe(original, target.findings)
    const comparison = compareTrees(original, working)
    expect(comparison.ok && comparison.report.removedItems.length).toBe(1)
    expect(comparison.ok && comparison.report.addedItems.map((item) => item.name)).toEqual(['ativo'])
    const reloaded = exportAndReload(working)
    const line = print(reloaded).split('\r\n').find((text) => text.startsWith('column(') && text.includes('name=ativo '))!
    expect(line).not.toMatch(/edit\./)
    expect(line).toContain('checkbox.on="S" checkbox.off="N"')
    expect(line).toContain('id=3 ')
    const after = column(run(reloaded, decisions, 'ativo'), 'ativo')
    expect(after.facts.family).toBe('checkbox')
    for (const id of ['column-style', 'checkbox-values', 'column-initial', 'column-tag', 'column-message', 'prop:checkbox.scale']) expect(rule(after.findings, id).status, id).toBe('conforme')
  })

  it('sem mapeamento, pede os valores e não troca o estilo', () => {
    const target = column(run(original, { fields: { ativo: { category: 'yes-no' } } }, 'ativo'), 'ativo')
    expect(rule(target.findings, 'column-style')).toMatchObject({ status: 'requer-informacao', change: null, needs: ['checkbox'] })
    expect(rule(target.findings, 'column-initial').needs).toEqual(['checkbox'])
  })
})

describe('Cenário D: DropDownDW', () => {
  it('configura a lista com coluna exibida e gravada, exporta e relê', () => {
    const decisions: Decisions = { fields: { categoria: { category: 'lookup-table', nullable: 'null', dddw: { name: 'd_lista_ficticia', displayColumn: 'nome', dataColumn: 'codigo', percentWidth: 150 } } } }
    const target = column(run(original, decisions, 'categoria'), 'categoria')
    const style = rule(target.findings, 'column-style')
    expect(style.recommendedRaw).toContain('dddw.lines=7 dddw.case=any dddw.required=no dddw.name=d_lista_ficticia dddw.displaycolumn=nome dddw.datacolumn=codigo dddw.percentwidth=150')
    expect(style.recommendedRaw).toContain('dddw.required=no')
    const reloaded = exportAndReload(applySafe(original, target.findings))
    const after = column(run(reloaded, decisions, 'categoria'), 'categoria')
    expect(after.facts.family).toBe('dddw')
    expect(rule(after.findings, 'dddw-config').status).toBe('conforme')
    expect(rule(after.findings, 'column-required').status).toBe('conforme')
  })

  it('não inventa DataWindow, Display Column nem Data Column', () => {
    const target = column(run(original, { fields: { categoria: { category: 'lookup-table' } } }, 'categoria'), 'categoria')
    expect(rule(target.findings, 'column-style')).toMatchObject({ status: 'requer-informacao', change: null })
    expect(rule(target.findings, 'column-style').needs).toEqual(expect.arrayContaining(['dddw', 'nullability']))
  })
})

describe('Cenário E: número de valor', () => {
  const decisions: Decisions = {
    fields: { valor: { category: 'numeric-value', nullable: 'not-null', format: '#,##0.00', validation: { templateId: 'intervalo', params: { min: '1', max: '9' } }, message: 'Valor fora da faixa', tag: 'Valor' } },
  }

  it('Format, validação por modelo, mensagem e Initial zero sobrevivem à exportação', () => {
    const target = column(run(original, decisions, 'valor'), 'valor')
    expect(rule(target.findings, 'column-format')).toMatchObject({ status: 'divergente', recommendedRaw: '"#,##0.00"' })
    expect(rule(target.findings, 'column-validation').recommended).toBe('double(gettext()) >= 1 and double(gettext()) <= 9')
    expect(rule(target.findings, 'column-initial')).toMatchObject({ status: 'divergente', recommended: '0' })
    expect(rule(target.findings, 'column-alignment').recommendedRaw).toBe('"1"')
    const reloaded = exportAndReload(applySafe(original, target.findings))
    expect(tableColumnAttr(reloaded, 2, 'initial')).toBe('"0"')
    expect(tableColumnAttr(reloaded, 2, 'validation')).toBe('"double(gettext()) >= 1 and double(gettext()) <= 9"')
    const after = column(run(reloaded, decisions, 'valor'), 'valor')
    for (const id of ['column-format', 'column-validation', 'column-message', 'column-initial', 'column-required']) expect(rule(after.findings, id).status, id).toBe('conforme')
  })

  it('parâmetros fora da forma e expressões personalizadas desbalanceadas são recusados', () => {
    const bad = column(run(original, { fields: { valor: { ...decisions.fields.valor, validation: { templateId: 'intervalo', params: { min: '1) or (1', max: '2' } } } } }, 'valor'), 'valor')
    expect(rule(bad.findings, 'column-validation')).toMatchObject({ status: 'requer-informacao', change: null })
    const custom = column(run(original, { fields: { valor: { ...decisions.fields.valor, validation: { custom: 'number(gettext() > 0' } } } }, 'valor'), 'valor')
    expect(rule(custom.findings, 'column-validation').reason).toBe('parênteses desbalanceados')
    const wrapped = column(run(original, { fields: { valor: { ...decisions.fields.valor, allowNull: true, validation: { templateId: 'positivo', params: {} } } } }, 'valor'), 'valor')
    expect(rule(wrapped.findings, 'column-validation').recommended).toBe('(double(gettext()) > 0) or isnull(gettext())')
  })
})

describe('Cenário F: datas, opções e mensagens', () => {
  it('data com máscara existente, NOT NULL e comparação com outro campo', () => {
    const decisions: Decisions = { fields: { nascimento: { nullable: 'not-null', validation: { templateId: 'depois-de', params: { ref: 'valor' } }, messageTemplateId: 'data', tag: 'nascimento' } } }
    const target = column(run(original, decisions, 'nascimento'), 'nascimento')
    expect(rule(target.findings, 'column-mask').status).toBe('conforme')
    expect(rule(target.findings, 'column-required')).toMatchObject({ status: 'divergente', recommendedRaw: 'yes' })
    expect(rule(target.findings, 'column-message').recommended).toBe('Confira a data de nascimento')
    const unknown = column(run(original, { fields: { nascimento: { validation: { templateId: 'depois-de', params: { ref: 'inexistente' } } } } }, 'nascimento'), 'nascimento')
    expect(rule(unknown.findings, 'column-validation').reason).toContain('não existe')
    const reloaded = exportAndReload(applySafe(original, target.findings))
    expect(tableColumnAttr(reloaded, 5, 'validation')).toBe('"date(gettext()) >= valor"')
  })

  it('RadioButtons usa a lista existente; sem lista, bloqueia', () => {
    const decisions: Decisions = { fields: { sexo: { category: 'option-set' }, descricao: { category: 'option-set' } } }
    const report = run(original, decisions)
    const sexo = rule(column(report, 'sexo').findings, 'column-style')
    expect(sexo).toMatchObject({ status: 'divergente', blocked: null })
    expect(sexo.recommendedRaw).toBe('radiobuttons.lefttext=yes radiobuttons.columns=3')
    const descricao = rule(column(report, 'descricao').findings, 'column-style')
    expect(descricao.blocked).toMatch(/lista de opções/)
    expect(descricao.change).toBeNull()
    const reloaded = exportAndReload(applySafe(original, column(report, 'sexo').findings))
    expect(print(reloaded)).toContain('values="Opcao A~tA/Opcao B~tB/"')
  })

  it('mensagem com aspas é recusada (sem escape em dois níveis)', () => {
    const target = column(run(original, string({ messageTemplateId: undefined, message: 'Campo "x"' }), 'descricao'), 'descricao')
    expect(rule(target.findings, 'column-message')).toMatchObject({ status: 'requer-informacao', change: null })
  })
})

describe('Cenário G: várias Columns em lote', () => {
  it('todas as alterações formam uma única árvore nova; uma recusa não aplica nada', () => {
    const decisions: Decisions = { presentation: 'freeform', fields: { ...string().fields, ativo: { category: 'yes-no', checkbox: { on: 'S', off: 'N' } } } }
    const report = run(original, decisions)
    const findings = [...report.columns.flatMap((item) => item.findings), ...report.general]
    const safe = withPreflight(findings, original, original).filter(isSafe)
    expect(safe.length).toBeGreaterThan(15)
    const working = applyChanges(original, safe.map((item) => item.change!), minter(), original)
    const reloaded = exportAndReload(working)
    const after = run(reloaded, decisions)
    expect(after.summary.seguras).toBe(0)
    // Atomicidade: uma alteração inválida no meio do lote recusa o lote inteiro.
    const bad = { kind: 'control' as const, itemKey: safe[0].subjectId, name: 'dddw.name', raw: 'x' }
    expect(() => applyChanges(original, [safe[0].change!, bad, safe[1].change!], minter(), original)).toThrow(/estilo/)
  })
})

describe('Cenário H: informações incompletas', () => {
  it('não inventa NOT NULL, tamanho, máscara, formato nem expressão', () => {
    const decisions: Decisions = { fields: { valor: { category: 'numeric-value' }, categoria: { category: 'string' }, ativo: { category: 'string-masked' } } }
    const report = run(original, decisions)
    const all = report.columns.flatMap((item) => item.findings)
    const changes = all.flatMap((item) => (item.change ? [item.change] : []))
    const names = changes.map((change) => (change.kind === 'style' ? change.values.map((value) => value.name).join(',') : change.name))
    expect(names.some((name) => /required|limit|mask|validation|validationmsg|format/.test(name))).toBe(false)
    expect(rule(column(report, 'valor').findings, 'column-required').needs).toEqual(['nullability'])
    expect(rule(column(report, 'categoria').findings, 'column-limit').needs).toEqual(['size'])
    expect(rule(column(report, 'valor').findings, 'column-format').needs).toEqual(['format'])
    expect(rule(column(report, 'valor').findings, 'column-validation').needs).toEqual(['validation'])
    // string-masked sem regra no perfil: não aplicável, nada inventado.
    expect(rule(column(report, 'ativo').findings, 'column-style').status).toBe('nao-aplicavel')
  })
})

describe('Especificação de Column no SRD', () => {
  it('grava em table(column=(...)) sem tocar no resto e recusa outros atributos', () => {
    const next = writeTableColumnAttr(original, 1, 'initial', '"x"')
    expect(print(next)).toBe(STANDARDS_SRD.replace('dbname="tabela_ficticia.descricao" )', 'dbname="tabela_ficticia.descricao" initial="x" )'))
    expect(() => writeTableColumnAttr(original, 1, 'type' as never, 'long')).toThrow()
    expect(() => writeTableColumnAttr(original, 99, 'initial', '"x"')).toThrow(/inexistente/)
  })

  it('a exportação recusa estilos misturados e a troca sem os atributos mínimos', () => {
    const key = original.items.find((item) => item.keyword === 'column' && print({ items: [item], tail: '' }).includes('name=categoria '))!.key
    const mixed = patchItems(original, [key], (item) => writeAttr(item, 'dddw.name', 'd_x', { allowInsert: true }))
    const comparison = compareTrees(original, mixed)
    expect(comparison.ok).toBe(false)
    expect(!comparison.ok && comparison.reason).toMatch(/estilos de edição misturados/)
    expect(() => replaceEditFamily(original, key, 'dddw', [{ name: 'dddw.name', raw: 'd_x' }], 'n1')).toThrow(/faltam/)
  })
})

describe('Perfil', () => {
  it('importa, exporta e reimporta o mesmo perfil', () => {
    const again = parseProfileText(profileToJson(TEST_PROFILE))
    expect(again).toEqual({ ok: true, profile: TEST_PROFILE })
    expect(DEMO_PROFILE.name).toMatch(/fictício/)
  })

  it('recusa formato desconhecido, valor fixo de atributo do campo e JSON inválido, sem repetir o conteúdo', () => {
    expect(parseProfileText('{ não é json')).toEqual({ ok: false, error: 'o arquivo não é um JSON válido' })
    expect(readProfile({ ...TEST_PROFILE_INPUT, format: 'outro' }).ok).toBe(false)
    const fixedLimit = readProfile({ ...TEST_PROFILE_INPUT, categories: { string: { style: 'edit', properties: { 'edit.limit': '10' } } } })
    expect(fixedLimit).toMatchObject({ ok: false, error: expect.stringMatching(/depende do campo/) })
    const wrongFamily = readProfile({ ...TEST_PROFILE_INPUT, categories: { string: { style: 'edit', properties: { 'dddw.allowedit': 'yes' } } } })
    expect(wrongFamily.ok).toBe(false)
    const undeclared = readProfile({ ...TEST_PROFILE_INPUT, validation: { templates: [{ id: 'x', label: 'x', kind: 'any', expression: '{y} > 0', params: [] }] } })
    expect(undeclared.ok).toBe(false)
  })

  it('o perfil de demonstração não traz cores, bordas nem valores próprios', () => {
    expect(DEMO_PROFILE.general.columnColorEditable).toBeNull()
    expect(DEMO_PROFILE.general.columnBorder).toBeNull()
    expect(DEMO_PROFILE.general.dataWindowColor).toBeNull()
  })
})

describe('Correções da revisão (et-review, ciclo 1)', () => {
  const keyOf = (tree: SrdTree, name: string) => tree.items.find((item) => item.keyword === 'column' && print({ items: [item], tail: '' }).includes(` name=${name} `))!.key
  const withAttr = (tree: SrdTree, name: string, attr: string, raw: string) => patchItems(tree, [keyOf(tree, name)], (item) => writeAttr(item, attr, raw, { allowInsert: true }))

  it('TAG preenchido sem informação do usuário fica conforme e nunca é cortado', () => {
    const tree = withAttr(original, 'descricao', 'tag', '"Valor | Total"')
    expect(rule(column(run(tree), 'descricao').findings, 'column-tag')).toMatchObject({ status: 'conforme', change: null })
  })

  it('o complemento F2 do perfil não é duplicado num TAG que já o tem', () => {
    const tree = withAttr(original, 'descricao', 'tag', '"Descricao (F2: itens)"')
    const same = rule(column(run(tree, { fields: { descricao: { f2: 'itens' } } }), 'descricao').findings, 'column-tag')
    expect(same.status).toBe('conforme')
    const other = rule(column(run(tree, { fields: { descricao: { f2: 'produtos' } } }), 'descricao').findings, 'column-tag')
    expect(other.recommended).toBe('Descricao (F2: produtos)')
  })

  it('editabilidade: protect=1 não editável; protect por expressão e tabsequence ausente não verificáveis', () => {
    const protectedTree = withAttr(original, 'descricao', 'protect', '"1"')
    expect(column(run(protectedTree), 'descricao').facts.editable).toMatchObject({ value: false })
    const dynamic = withAttr(original, 'descricao', 'protect', '"0~tif(1=1,1,0)"')
    expect(column(run(dynamic), 'descricao').facts.editable.value).toBeNull()
    expect(rule(column(run(dynamic), 'descricao').findings, 'column-background').status).toBe('nao-verificavel')
    const noTab = parse(STANDARDS_SRD.replace(' tabsequence=10 ', ' '))
    expect(column(run(noTab), 'descricao').facts.editable).toMatchObject({ value: null, reason: 'tabsequence ausente no SRD' })
  })

  it('Column não editável sem validação e com nulidade desconhecida pede a nulidade', () => {
    const tree = parse(STANDARDS_SRD.replace(' validation="double(gettext()) <> 0" )', ' )'))
    expect(rule(column(run(tree), 'codigo').findings, 'column-validation')).toMatchObject({ status: 'requer-informacao', needs: ['nullability'] })
  })

  it('Column nova com padrão não herda TAG, formato, limite nem Required do modelo', () => {
    let tree = withAttr(original, 'descricao', 'tag', '"Descricao"')
    tree = withAttr(tree, 'descricao', 'edit.required', 'yes')
    const spec = { templateKey: keyOf(tree, 'descricao'), band: 'detail', geometry: { kind: 'box' as const, x: 700, y: 10, width: 300, height: 60 }, text: null, fieldIndex: 2 }
    const created = createControl(tree, spec, 'n1')
    const result = standardizeNewColumn(created, 'n1', TEST_PROFILE, { fields: { valor: { category: 'numeric-value' } } }, original, minter())
    const line = print({ items: [result.items.find((item) => item.key === 'n1')!], tail: '' })
    expect(line).not.toMatch(/\btag=|format=|edit\.required|edit\.limit/)
    expect(line).toContain('background.color="222"')
    const report = column(run(result, { fields: { valor: { category: 'numeric-value' } } }), 'valor_1')
    expect(rule(report.findings, 'column-tag').needs).toEqual(['tag'])
    expect(rule(report.findings, 'column-format').needs).toEqual(['format'])
  })

  it('classificação definida no perfil e tipos decimal(p,s)', () => {
    const profile = readProfile({ ...TEST_PROFILE_INPUT, classifications: { Valor: 'numeric-value' } })
    if (!profile.ok) throw new Error(profile.error)
    const report = analyze({ document: adaptTree(original, STANDARDS_SRD), tree: original, profile: profile.profile, decisions: NO_DECISIONS })
    expect(column(report, 'valor').classification).toMatchObject({ category: 'numeric-value', origin: 'profile' })
    expect(dataKindOf('decimal(10,2)')).toEqual({ kind: 'numeric', size: null })
    expect(dataKindOf('char(12)')).toEqual({ kind: 'char', size: 12 })
  })

  it('perfil estrito: chave desconhecida, quebra de linha e expressão desbalanceada são recusadas', () => {
    expect(readProfile({ ...TEST_PROFILE_INPUT, general: { ...TEST_PROFILE_INPUT.general, tagRequird: true } })).toMatchObject({ ok: false, error: expect.stringMatching(/chave desconhecida/) })
    expect(readProfile({ ...TEST_PROFILE_INPUT, general: { ...TEST_PROFILE_INPUT.general, f2Suffix: ' (F2:\n{descricao})' } }).ok).toBe(false)
    const unbalanced = { ...TEST_PROFILE_INPUT.validation, templates: [{ id: 'x', label: 'x', kind: 'any', expression: 'len(gettext() > 0', params: [] }] }
    expect(readProfile({ ...TEST_PROFILE_INPUT, validation: unbalanced })).toMatchObject({ ok: false, error: expect.stringMatching(/desbalanceados/) })
    expect(checkMessage("Valor d'agua")).toMatchObject({ ok: false })
    expect(encodeMessage('Valor inválido')).toEqual({ ok: true, raw: `"'Valor inválido'"` })
  })

  it('campo com nome de propriedade do protótipo não confunde as informações do usuário', () => {
    const tree = parse(STANDARDS_SRD.replace('name=descricao dbname', 'name=constructor dbname').replace('name=descricao visible', 'name=constructor visible'))
    expect(() => run(tree)).not.toThrow()
    expect(rule(column(run(tree), 'constructor').findings, 'column-style').needs).toEqual(['category'])
  })
})
