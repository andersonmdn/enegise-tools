/**
 * Decodificação estrita dos bytes de um SRD, só para leitura no laboratório.
 *
 * Não é a camada `io` nem a atividade F1-06: não guarda nem restaura bytes, não escolhe
 * codificação de saída e não normaliza finais de linha. Segue a regra da "decodificação estrita"
 * registrada no plano oficial: o BOM define a codificação e é retirado (o parser recusa BOM);
 * sem BOM, só UTF-8. Nada é presumido: o que não decodifica é recusado, sem fallback.
 */

export type SrdEncoding = 'utf-8' | 'utf-16le' | 'utf-16be'

export const ENCODING_LABELS: Record<SrdEncoding, string> = {
  'utf-8': 'UTF-8',
  'utf-16le': 'UTF-16 LE',
  'utf-16be': 'UTF-16 BE',
}

export type LineEndingKind = 'none' | 'crlf' | 'lf' | 'cr' | 'mixed'

export interface LineEndings {
  readonly kind: LineEndingKind
  readonly crlf: number
  readonly lf: number
  readonly cr: number
}

export type DecodeResult =
  | {
      readonly ok: true
      /** Texto sem o BOM, exatamente como decodificado. */
      readonly text: string
      readonly encoding: SrdEncoding
      readonly bom: boolean
      readonly lineEndings: LineEndings
    }
  | { readonly ok: false; readonly reason: string; readonly encoding: SrdEncoding | null; readonly bom: boolean }

const BOMS: readonly { readonly bytes: readonly number[]; readonly encoding: SrdEncoding }[] = [
  { bytes: [0xef, 0xbb, 0xbf], encoding: 'utf-8' },
  { bytes: [0xff, 0xfe], encoding: 'utf-16le' },
  { bytes: [0xfe, 0xff], encoding: 'utf-16be' },
]

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return bytes.length >= prefix.length && prefix.every((byte, i) => bytes[i] === byte)
}

export function decodeSrdBytes(bytes: Uint8Array): DecodeResult {
  // FF FE 00 00 começa como o BOM UTF-16 LE: sem esta verificação, UTF-32 seria lido como UTF-16.
  if (startsWith(bytes, [0xff, 0xfe, 0x00, 0x00]) || startsWith(bytes, [0x00, 0x00, 0xfe, 0xff])) {
    return { ok: false, reason: 'BOM de UTF-32: codificação não suportada', encoding: null, bom: true }
  }

  const bom = BOMS.find((candidate) => startsWith(bytes, candidate.bytes))
  const encoding = bom?.encoding ?? 'utf-8'
  const body = bytes.subarray(bom?.bytes.length ?? 0)
  const hasBom = bom !== undefined

  if (encoding !== 'utf-8' && body.length % 2 !== 0) {
    return {
      ok: false,
      reason: `número ímpar de bytes depois do BOM ${ENCODING_LABELS[encoding]}: arquivo truncado ou corrompido`,
      encoding,
      bom: hasBom,
    }
  }

  let text: string
  try {
    text = new TextDecoder(encoding, { fatal: true, ignoreBOM: true }).decode(body)
  } catch {
    const hint =
      encoding === 'utf-8' && !hasBom
        ? ' Sem BOM, só UTF-8 é aceito; ANSI (Windows-1252) e outras codificações não são presumidas.'
        : ''
    return {
      ok: false,
      reason: `bytes inválidos para ${ENCODING_LABELS[encoding]}.${hint}`,
      encoding,
      bom: hasBom,
    }
  }

  if (!hasBom && text.includes('\u0000')) {
    return {
      ok: false,
      reason: 'caractere nulo sem BOM: provável UTF-16 sem BOM. A codificação não é presumida.',
      encoding,
      bom: false,
    }
  }

  return { ok: true, text, encoding, bom: hasBom, lineEndings: countLineEndings(text) }
}

/** Só conta: CRLF é uma quebra; LF e CR isolados são contados à parte. */
export function countLineEndings(text: string): LineEndings {
  let crlf = 0
  let lf = 0
  let cr = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '\r') {
      if (text[i + 1] === '\n') {
        crlf++
        i++
      } else cr++
    } else if (char === '\n') lf++
  }
  const kinds = [crlf > 0, lf > 0, cr > 0].filter(Boolean).length
  const kind: LineEndingKind =
    kinds === 0 ? 'none' : kinds > 1 ? 'mixed' : crlf > 0 ? 'crlf' : lf > 0 ? 'lf' : 'cr'
  return { kind, crlf, lf, cr }
}
