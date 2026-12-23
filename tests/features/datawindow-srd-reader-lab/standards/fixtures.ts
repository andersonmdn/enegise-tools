import { PROFILE_FORMAT, PROFILE_VERSION, readProfile, type StandardsProfile } from '@/features/datawindow-srd-reader-lab/standards/profile'

/**
 * SRD e perfil inteiramente fictícios para os Padrões de DataWindow. Os valores do perfil de teste
 * são escolhidos para exercitar o motor e **não** representam regras de nenhuma organização.
 *
 * Campos:
 * 1. descricao char(30), Edit, editável, sem TAG.
 * 2. valor decimal(2), Edit, format [general], editável.
 * 3. ativo char(1), Edit, editável: candidato a Sim/Não.
 * 4. categoria long, Edit, editável: candidato a tabela de referência.
 * 5. nascimento date, EditMask com máscara, editável.
 * 6. sexo char(1), Edit com lista `values` literal: candidato a RadioButtons.
 * 7. codigo long, fora da ordem de tabulação (não editável), com validação existente.
 */
export const STANDARDS_SRD_LINES = [
  '$PBExportHeader$d_padroes_ficticio.srd',
  'release 22;',
  'datawindow(units=0 timer_interval=0 color=16777215 processing=0 )',
  'header(height=80 color="536870912" )',
  'detail(height=400 color="536870912" )',
  'table(column=(type=char(30) updatewhereclause=yes name=descricao dbname="tabela_ficticia.descricao" )',
  ' column=(type=decimal(2) updatewhereclause=yes name=valor dbname="tabela_ficticia.valor" )',
  ' column=(type=char(1) updatewhereclause=yes name=ativo dbname="tabela_ficticia.ativo" )',
  ' column=(type=long updatewhereclause=yes name=categoria dbname="tabela_ficticia.categoria" )',
  ' column=(type=date updatewhereclause=yes name=nascimento dbname="tabela_ficticia.nascimento" )',
  ' column=(type=char(1) updatewhereclause=yes name=sexo dbname="tabela_ficticia.sexo" )',
  ' column=(type=long updatewhereclause=yes name=codigo dbname="tabela_ficticia.codigo" validation="double(gettext()) <> 0" )',
  ' retrieve="SELECT descricao, valor, ativo, categoria, nascimento, sexo, codigo FROM tabela_ficticia" )',
  'text(band=header alignment="0" text="Descricao" border="0" color="0" x="10" y="10" height="60" width="300" name=descricao_t visible="1" )',
  'column(band=detail id=1 alignment="0" tabsequence=10 border="0" color="0" x="10" y="10" height="60" width="600" format="[general]" name=descricao visible="1" edit.limit=0 edit.case=any edit.autoselect=no edit.focusrectangle=no font.face="Arial" font.height="-10" background.mode="2" background.color="16777215" )',
  'column(band=detail id=2 alignment="0" tabsequence=20 border="0" color="0" x="10" y="80" height="60" width="300" format="[general]" name=valor visible="1" edit.limit=0 edit.case=any edit.autoselect=yes font.face="Arial" font.height="-10" background.mode="2" background.color="16777215" )',
  'column(band=detail id=3 alignment="0" tabsequence=30 border="0" color="0" x="10" y="150" height="60" width="100" format="[general]" name=ativo visible="1" edit.limit=1 edit.case=any edit.autoselect=yes font.face="Arial" font.height="-10" background.mode="2" background.color="16777215" )',
  'column(band=detail id=4 alignment="0" tabsequence=40 border="0" color="0" x="10" y="220" height="60" width="300" format="[general]" name=categoria visible="1" edit.limit=0 edit.case=any edit.autoselect=yes font.face="Arial" font.height="-10" background.mode="2" background.color="16777215" )',
  'column(band=detail id=5 alignment="0" tabsequence=50 border="0" color="0" x="10" y="290" height="60" width="300" format="dd/mm/yyyy" name=nascimento visible="1" editmask.mask="dd/mm/yyyy" font.face="Arial" font.height="-10" background.mode="2" background.color="16777215" )',
  'column(band=detail id=6 alignment="0" tabsequence=60 border="0" color="0" x="400" y="150" height="60" width="300" format="[general]" values="Opcao A~tA/Opcao B~tB/" name=sexo visible="1" edit.limit=1 edit.case=any edit.autoselect=yes font.face="Arial" font.height="-10" background.mode="2" background.color="16777215" )',
  'column(band=detail id=7 alignment="1" tabsequence=0 border="0" color="0" x="400" y="10" height="60" width="200" format="[general]" name=codigo visible="1" edit.limit=0 edit.case=any edit.autoselect=yes font.face="Arial" font.height="-10" background.mode="2" background.color="16777215" )',
  '',
]

export const STANDARDS_SRD = STANDARDS_SRD_LINES.join('\r\n')

export const TEST_PROFILE_INPUT = {
  format: PROFILE_FORMAT,
  version: PROFILE_VERSION,
  id: 'teste-sintetico',
  name: 'Perfil sintético de teste',
  description: 'Valores fictícios',
  general: {
    dataWindowColor: 111,
    columnColorEditable: 222,
    columnColorReadOnly: 333,
    columnBorder: 2,
    textBorderFreeform: 4,
    textBorderTabular: 1,
    alignmentNumeric: 1,
    alignmentOther: 0,
    tagRequired: true,
    f2Suffix: ' (F2: {descricao})',
  },
  categories: {
    string: { style: 'edit', properties: { 'edit.focusrectangle': 'yes', 'edit.case': 'lower' }, limitFromSize: true, requiredFromNullability: true },
    'numeric-value': { style: 'edit', properties: { 'edit.autoselect': 'no' }, formatRequired: true, requiredFromNullability: true, formatSuggestions: ['0.000'] },
    'yes-no': { style: 'checkbox', properties: { 'checkbox.scale': 'yes' } },
    'option-set': { style: 'radiobuttons', alternatives: ['ddlb'], properties: { 'radiobuttons.lefttext': 'yes', 'radiobuttons.columns': '3', 'ddlb.vscrollbar': 'no' } },
    'lookup-table': { style: 'dddw', properties: { 'dddw.lines': '7', 'dddw.case': 'any' }, requiredFromNullability: true },
    date: { style: 'editmask', properties: {}, maskRequired: true, requiredFromNullability: true, maskSuggestions: ['yyyy-mm-dd'] },
  },
  validation: {
    requireForEditable: true,
    requireForRequired: true,
    templates: [
      { id: 'positivo', label: 'Positivo', kind: 'numeric', expression: 'double(gettext()) > 0', params: [] },
      {
        id: 'intervalo',
        label: 'Intervalo',
        kind: 'numeric',
        expression: 'double(gettext()) >= {min} and double(gettext()) <= {max}',
        params: [
          { key: 'min', label: 'mínimo', type: 'number' },
          { key: 'max', label: 'máximo', type: 'number' },
        ],
      },
      { id: 'com-conteudo', label: 'Com conteúdo', kind: 'string', expression: 'len(gettext()) > 0', params: [] },
      { id: 'depois-de', label: 'Depois de outra data', kind: 'datetime', expression: 'date(gettext()) >= {ref}', params: [{ key: 'ref', label: 'data de referência', type: 'column' }] },
    ],
    nullableWrapper: '{expr} or isnull(gettext())',
    messageForRequired: true,
    messageForDates: true,
    messageTemplates: [
      { id: 'invalido', label: 'Campo recusado', kind: 'any', text: '{campo} não é um valor aceito' },
      { id: 'data', label: 'Data recusada', kind: 'datetime', text: 'Confira a data de {campo}' },
    ],
  },
  initial: { zeroForNumericValues: true },
  classifications: {},
}

const read = readProfile(TEST_PROFILE_INPUT)
if (!read.ok) throw new Error(read.error)
export const TEST_PROFILE: StandardsProfile = read.profile
