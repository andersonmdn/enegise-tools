import { parse, type SrdItem } from '@/features/datawindow-editor/syntax'

/**
 * Modelos sintéticos de criação (experimental, etapa 7).
 *
 * Usados só quando o arquivo aberto não tem um controle do mesmo tipo que sirva de modelo. Cada
 * modelo é uma instrução mínima escrita pelo laboratório:
 * - **atributos**: só nomes observados em instruções do mesmo tipo exportadas pelo PowerBuilder
 *   2022 (DW_REFERENCE_LOCAL, GEOMETRIC_SHAPE_EXAMPLE, COMPUTE_EXAMPLE, BITMAP_EXAMPLE), na mesma
 *   ordem relativa; atributos de gradiente, dica (`tooltip.*`) e HTML ficam de fora: o PowerBuilder
 *   usa o valor padrão quando faltam, como nos SRDs de versões anteriores;
 * - **valores**: neutros e escritos aqui (preto, branco, fundo transparente, fonte Arial 10 pt,
 *   códigos padrão de traço e preenchimento); nenhum valor, texto, expressão ou nome vem de um
 *   documento real;
 * - **forma**: `band` e `name` sem aspas, demais valores entre aspas, um espaço entre atributos e
 *   `" )"` no fim, como na exportação do PowerBuilder 2022.
 *
 * Posição, tamanho, banda, nome, texto, expressão e arquivo da imagem são sempre trocados por
 * `createControl`; os valores de geometria daqui são só marcadores. Column e Button não têm
 * modelo sintético: Column depende do estilo de edição do campo, e não há Button em exportação
 * real disponível para conferir a forma.
 *
 * Aceitação pelo PowerBuilder 2022 R3 da forma mínima: PENDENTE (cenário no plano da etapa 7).
 */

export type SyntheticKind = 'text' | 'compute' | 'line' | 'rectangle' | 'roundrectangle' | 'ellipse' | 'groupbox' | 'bitmap'

/** Medidas que dependem da unidade do DataWindow, já convertidas para a unidade nativa. */
export interface SyntheticMetrics {
  /** Espessura de traço de 1 pixel de tela. */
  readonly penWidth: number
  /** Raio dos cantos do RoundRectangle (8 pixels de tela). */
  readonly cornerX: number
  readonly cornerY: number
}

const FONT = 'font.face="Arial" font.height="-10" font.weight="400" font.family="2" font.pitch="2" font.charset="0"'
const BACKGROUND = 'background.mode="1" background.color="16777215"'
const BOX = 'x="0" y="0" height="1" width="1"'

function sources(metrics: SyntheticMetrics): Record<SyntheticKind, string> {
  const pen = `pen.style="0" pen.width="${metrics.penWidth}" pen.color="0"`
  const fill = `brush.hatch="6" brush.color="16777215" ${pen}`
  return {
    text: `text(band=detail alignment="0" text="" border="0" color="0" ${BOX} name=t visible="1" ${FONT} ${BACKGROUND} )`,
    compute: `compute(band=detail alignment="0" expression="" border="0" color="0" ${BOX} format="[general]" name=compute visible="1" ${FONT} ${BACKGROUND} )`,
    line: `line(band=detail x1="0" y1="0" x2="1" y2="0" name=l visible="1" ${pen} ${BACKGROUND} )`,
    rectangle: `rectangle(band=detail ${BOX} name=r visible="1" ${fill} ${BACKGROUND} )`,
    roundrectangle: `roundrectangle(band=detail ellipseheight="${metrics.cornerY}" ellipsewidth="${metrics.cornerX}" ${BOX} name=rr visible="1" ${fill} ${BACKGROUND} )`,
    ellipse: `ellipse(band=detail ${BOX} name=oval visible="1" ${fill} ${BACKGROUND} )`,
    groupbox: `groupbox(band=detail text="" border="2" color="0" ${BOX} name=gb visible="1" ${FONT} ${BACKGROUND} )`,
    bitmap: `bitmap(band=detail filename="" ${BOX} border="0" name=p visible="1" )`,
  }
}

export const SYNTHETIC_KINDS: readonly SyntheticKind[] = ['text', 'compute', 'line', 'rectangle', 'roundrectangle', 'ellipse', 'groupbox', 'bitmap']

export function isSyntheticKind(kind: string): kind is SyntheticKind {
  return (SYNTHETIC_KINDS as readonly string[]).includes(kind)
}

/** Texto da instrução sintética, para conferência e testes. */
export function syntheticSource(kind: SyntheticKind, metrics: SyntheticMetrics): string {
  return sources(metrics)[kind]
}

/**
 * Instrução sintética lida pelo próprio parser (nunca montada à mão), com a identidade `key`. A
 * quebra de linha antes dela é definida por quem a insere no documento.
 */
export function syntheticItem(kind: SyntheticKind, metrics: SyntheticMetrics, key: string): SrdItem {
  const tree = parse(syntheticSource(kind, metrics))
  if (tree.items.length !== 1 || tree.tail !== '') throw new Error('modelo sintético inválido')
  return { ...tree.items[0], key }
}

/** Medidas inteiras e positivas: nunca grava zero nem fração. */
export function metricsOf(toNative: (axis: 'x' | 'y', px: number) => number): SyntheticMetrics {
  const whole = (value: number) => Math.max(1, Math.round(value))
  return { penWidth: whole(toNative('x', 1)), cornerX: whole(toNative('x', 8)), cornerY: whole(toNative('y', 8)) }
}
