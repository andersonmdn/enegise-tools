import type { ControlKind, LabElement } from '../model/types'
import { hasHexMarker } from '../model/values'
import { EDIT_STYLE_PREFIXES } from './properties'
import { isSyntheticKind, type SyntheticKind } from './synthetic'

/**
 * Catálogo de criação de controles (experimental, etapas 5 e 6) e escolha do modelo.
 *
 * Todo controle novo é cópia de um controle **do mesmo tipo já existente no próprio arquivo**
 * (doc 04 §5: modelos vêm de uma DW salva pelo PowerBuilder). Nenhum atributo é inventado; quem
 * cria troca só identidade, nome, banda, posição e, conforme o tipo, texto, expressão ou o campo
 * de dados. Fonte única das regras: a paleta, a área de trabalho e os testes leem daqui.
 */

export type CreateKind = Extract<
  ControlKind,
  'text' | 'compute' | 'column' | 'line' | 'rectangle' | 'roundrectangle' | 'ellipse' | 'button' | 'groupbox' | 'bitmap'
>

export type PaletteGroup = 'data' | 'shape' | 'control'

export const PALETTE_LABELS: Record<PaletteGroup, string> = {
  data: 'Texto e dados',
  shape: 'Formas',
  control: 'Controles',
}

export interface CreateDef {
  readonly kind: CreateKind
  /** Nome do tipo como no PowerBuilder. */
  readonly label: string
  readonly palette: PaletteGroup
  /**
   * O que o usuário precisa informar além da posição:
   * - `field`: um campo de `table(...)` (Column);
   * - `expression`: a expressão (Compute), nunca copiada do modelo.
   */
  readonly needs: 'field' | 'expression' | null
  /** Texto inicial gravado em `text`, quando o modelo tem esse atributo. */
  readonly initialText: string | null
  /** Etapa 7: tem modelo sintético (`synthetic.ts`) para quando o arquivo não tem modelo utilizável. */
  readonly synthetic: boolean
}

export const CREATABLE: readonly CreateDef[] = [
  { kind: 'text', label: 'Text', palette: 'data', needs: null, initialText: 'Texto', synthetic: true },
  { kind: 'compute', label: 'Compute', palette: 'data', needs: 'expression', initialText: null, synthetic: true },
  { kind: 'column', label: 'Column', palette: 'data', needs: 'field', initialText: null, synthetic: false },
  { kind: 'line', label: 'Line', palette: 'shape', needs: null, initialText: null, synthetic: true },
  { kind: 'rectangle', label: 'Rectangle', palette: 'shape', needs: null, initialText: null, synthetic: true },
  { kind: 'roundrectangle', label: 'RoundRectangle', palette: 'shape', needs: null, initialText: null, synthetic: true },
  { kind: 'ellipse', label: 'Ellipse', palette: 'shape', needs: null, initialText: null, synthetic: true },
  { kind: 'button', label: 'Button', palette: 'control', needs: null, initialText: 'Botão', synthetic: false },
  { kind: 'groupbox', label: 'GroupBox', palette: 'control', needs: null, initialText: 'Grupo', synthetic: true },
  { kind: 'bitmap', label: 'Bitmap', palette: 'control', needs: null, initialText: null, synthetic: true },
]

export function createDef(kind: CreateKind): CreateDef {
  return CREATABLE.find((def) => def.kind === kind)!
}

/** Estilo de edição da Column (`edit`, `editmask`...), pelo prefixo dos atributos; `null` sem nenhum. */
export function editStyleOf(element: LabElement): string | null {
  for (const attr of element.attrs ?? []) {
    const name = attr.name.toLowerCase()
    const prefix = EDIT_STYLE_PREFIXES.find((candidate) => name.startsWith(candidate))
    if (prefix) return prefix.slice(0, -1)
  }
  return null
}

/**
 * Atributos copiados do modelo que dependem do contexto do controle de origem e merecem revisão
 * depois de criar (formato de outro campo, ordem de tabulação, ação de botão, imagem...).
 */
const REVIEW: Partial<Record<CreateKind, readonly string[]>> = {
  column: ['format', 'tabsequence', 'protect', 'tag', 'edit.limit', 'edit.case'],
  compute: ['format', 'tabsequence', 'tag'],
  text: ['tag'],
  button: ['action', 'filename', 'tag'],
  bitmap: ['filename', 'tag'],
  groupbox: ['tag'],
}

/** Atributos herdados presentes no elemento, para o aviso de revisão. */
export function inheritedToReview(element: LabElement): string[] {
  const kind = element.control as CreateKind | null
  const names = kind ? (REVIEW[kind] ?? []) : []
  const present = new Set((element.attrs ?? []).map((attr) => attr.name.toLowerCase()))
  return names.filter((name) => present.has(name))
}

export type TemplatePick =
  /** Controle do próprio arquivo, copiado com todos os atributos. */
  | { readonly ok: true; readonly source: 'document'; readonly element: LabElement }
  /** Modelo sintético do laboratório; `fallback` diz por que o arquivo não serviu. */
  | { readonly ok: true; readonly source: 'synthetic'; readonly kind: SyntheticKind; readonly fallback: string }
  | { readonly ok: false; readonly reason: string }

/**
 * Modelo para criar: o do próprio arquivo, se houver um utilizável (`documentTemplate`); senão o
 * sintético do tipo, quando existe. Sem nenhum, a criação fica indisponível com o motivo.
 */
export function pickTemplate(elements: readonly LabElement[], kind: CreateKind): TemplatePick {
  const fromDocument = documentTemplate(elements, kind)
  if (fromDocument.ok) return fromDocument
  if (isSyntheticKind(kind) && createDef(kind).synthetic) return { ok: true, source: 'synthetic', kind, fallback: fromDocument.reason }
  return fromDocument
}

/**
 * Modelo de Column para um campo: um objeto visual do **próprio campo**, se houver (a cópia leva o
 * estilo de edição e o formato dele, como duplicar); senão, a regra geral de `pickTemplate`.
 */
export function pickColumnTemplate(elements: readonly LabElement[], fieldId: string): TemplatePick {
  const own = elements.find((element) => element.control === 'column' && element.tableColumnId === fieldId && element.geometry !== null)
  if (own) return { ok: true, source: 'document', element: own }
  return pickTemplate(elements, 'column')
}

/**
 * Modelo do próprio arquivo para criar um controle do tipo: o primeiro com banda, posição em inteiros
 * literais e **sem** atributos por expressão (`~t`) ou `$$HEX$$`, que seriam copiados para o
 * controle novo e poderiam citar outros objetos. Column exige também estilo de edição simples
 * (`edit.*` ou nenhum) e ligação a um campo de `table(...)`: máscaras, listas e DropDownDataWindow
 * são próprios do campo de origem.
 */
function documentTemplate(elements: readonly LabElement[], kind: CreateKind): TemplatePick {
  const label = createDef(kind).label
  const sameKind = elements.filter((element) => element.category === 'control' && element.control === kind)
  if (sameKind.length === 0) {
    return { ok: false, reason: `o arquivo não tem um ${label} para servir de modelo (modelos vêm de uma DW salva pelo PowerBuilder, doc 04 §5)` }
  }
  const placed = sameKind.filter((element) => element.geometry !== null)
  if (placed.length === 0) return { ok: false, reason: `nenhum ${label} do arquivo tem posição em inteiros literais para servir de modelo` }
  const clean = placed.filter((element) => !(element.attrs ?? []).some((attr) => attr.reading === 'expression' || hasHexMarker(attr.raw)))
  if (clean.length === 0) {
    return { ok: false, reason: `todo ${label} do arquivo tem atributos por expressão ou $$HEX$$, que seriam copiados para o controle novo` }
  }
  if (kind !== 'column') return { ok: true, source: 'document', element: clean[0] }
  const linked = clean.filter((element) => element.tableColumnId !== null)
  const simple = linked.find((element) => {
    const style = editStyleOf(element)
    return style === null || style === 'edit'
  })
  if (!simple) {
    return {
      ok: false,
      reason:
        'nenhuma Column do arquivo tem estilo de edição simples (edit) para servir de modelo: máscaras, listas e DropDownDataWindow são próprios do campo de origem',
    }
  }
  return { ok: true, source: 'document', element: simple }
}
