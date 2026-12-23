import type { LabElement } from '../model/types'
import { findAttr, integerAttr, textAttr, unescape } from '../model/values'

/**
 * Estilo de edição de uma Column, lido da sintaxe do SRD (prefixos `edit.`, `editmask.`, `ddlb.`,
 * `dddw.`, `checkbox.`, `radiobuttons.`), só para a aparência estática do desenho. Nada é
 * executado: listas não abrem, DataWindows filhas não são lidas e nenhuma opção é inventada.
 *
 * Aparência medida na captura de referência do Painter (calibração visual):
 * - DropDownListBox e DropDownDataWindow com `useasborder=yes`: botão de seta de 16 px, rente à
 *   direita da caixa, com relevo 3D elevado e triângulo preto.
 * - CheckBox: quadrado de 13 px rente à esquerda (3D rebaixado com `threed=yes`), seguido do
 *   `checkbox.text`.
 * - O Painter mostra o nome da Column sempre à esquerda, qualquer que seja o `alignment`.
 *
 * RadioButtons não aparece na referência: o desenho (círculos com as legendas de `values`) é
 * análogo e fica pendente de confirmação no PowerBuilder.
 */

export type EditStyleKind = 'edit' | 'editmask' | 'ddlb' | 'dddw' | 'checkbox' | 'radiobuttons' | 'none'

export interface CheckBoxLook {
  /** `checkbox.text` literal; `null` sem texto ou com expressão. */
  readonly text: string | null
  /** `checkbox.lefttext=yes`: texto antes do quadrado. */
  readonly leftText: boolean
  /** `checkbox.threed=yes` (ou `3d`): quadrado com relevo; senão, contorno simples. */
  readonly threeD: boolean
}

export interface RadioLook {
  /** Legendas de `values` (antes de cada `~t`), na ordem do arquivo, até `MAX_RADIO_OPTIONS`; vazio sem lista literal. */
  readonly options: readonly string[]
  /** `radiobuttons.columns`, entre 1 e o número de opções desenhadas. */
  readonly columns: number
  readonly leftText: boolean
  readonly threeD: boolean
}

export interface EditStyle {
  readonly kind: EditStyleKind
  /** Lista suspensa com o botão de seta sempre visível (`ddlb.useasborder` / `dddw.useasborder`). */
  readonly dropdownArrow: boolean
  readonly checkbox: CheckBoxLook | null
  readonly radio: RadioLook | null
}

/** Teto do desenho de opções: um SRD com listas enormes não pode travar a aba. */
export const MAX_RADIO_OPTIONS = 64

const NONE: EditStyle = { kind: 'none', dropdownArrow: false, checkbox: null, radio: null }

/** Ordem de prioridade: um estilo "forte" vence prefixos residuais de outro. */
const PRECEDENCE: readonly Exclude<EditStyleKind, 'none'>[] = ['checkbox', 'radiobuttons', 'dddw', 'ddlb', 'editmask', 'edit']

/** Valor `yes`/`no` literal; expressões e outros valores contam como "não". */
function yes(element: LabElement, name: string): boolean {
  return (textAttr(element.attrs, name) ?? '').trim().toLowerCase() === 'yes'
}

export function editStyle(element: LabElement): EditStyle {
  if (element.control !== 'column' || !element.attrs) return NONE
  const names = element.attrs.map((attr) => attr.name.toLowerCase())
  const kind = PRECEDENCE.find((prefix) => names.some((name) => name.startsWith(`${prefix}.`)))
  if (!kind) return NONE
  if (kind === 'checkbox') {
    return {
      kind,
      dropdownArrow: false,
      checkbox: { text: textAttr(element.attrs, 'checkbox.text'), leftText: yes(element, 'checkbox.lefttext'), threeD: yes(element, 'checkbox.threed') || yes(element, 'checkbox.3d') },
      radio: null,
    }
  }
  if (kind === 'radiobuttons') {
    const columns = integerAttr(element.attrs, 'radiobuttons.columns')
    const options = valueLabels(element).slice(0, MAX_RADIO_OPTIONS)
    const declared = columns.status === 'ok' && columns.value > 0 ? columns.value : 1
    return {
      kind,
      dropdownArrow: false,
      checkbox: null,
      radio: {
        options,
        // Nunca mais colunas que opções desenhadas (no mínimo 1).
        columns: Math.min(declared, Math.max(1, options.length)),
        leftText: yes(element, 'radiobuttons.lefttext'),
        threeD: yes(element, 'radiobuttons.threed') || yes(element, 'radiobuttons.3d'),
      },
    }
  }
  const dropdownArrow = (kind === 'ddlb' || kind === 'dddw') && yes(element, `${kind}.useasborder`)
  return { kind, dropdownArrow, checkbox: null, radio: null }
}

/**
 * Legendas da lista de códigos (`values="Legenda~tvalor/Legenda~tvalor/"`). Só lista literal entre
 * aspas; a leitura é do texto bruto, porque o `~t` faria o valor parecer expressão.
 */
export function valueLabels(element: LabElement): string[] {
  const attr = findAttr(element.attrs, 'values')
  if (!attr || attr.raw.length < 2 || !attr.raw.startsWith('"') || !attr.raw.endsWith('"')) return []
  const inner = attr.raw.slice(1, -1)
  const labels: string[] = []
  let current = ''
  let inLabel = true
  for (let i = 0; i < inner.length; i++) {
    const char = inner[i]
    if (char === '~' && i + 1 < inner.length) {
      const next = inner[i + 1]
      i++
      if (next === 't') inLabel = false
      else if (inLabel) current += `~${next}`
      continue
    }
    if (char === '/') {
      if (current.length > 0) labels.push(unescape(current))
      current = ''
      inLabel = true
      continue
    }
    if (inLabel) current += char
  }
  if (inLabel && current.length > 0) labels.push(unescape(current))
  return labels
}
