/**
 * Seleção e leitura local do arquivo. Só usa `File.arrayBuffer()`: os bytes ficam na memória da
 * aba e nada é enviado, gravado ou posto na URL.
 */

/** Acima disso a leitura é recusada antes de começar, para não travar a aba. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024

export interface FileInfo {
  readonly name: string
  readonly size: number
}

export type FileCheck = { readonly ok: true } | { readonly ok: false; readonly reason: string }

/** Valida a seleção sem ler o conteúdo. */
export function checkFile(file: FileInfo): FileCheck {
  if (!/\.srd$/i.test(file.name)) {
    return { ok: false, reason: 'o arquivo não tem a extensão .srd' }
  }
  if (file.size > MAX_FILE_BYTES) {
    return {
      ok: false,
      reason: `o arquivo tem ${formatBytes(file.size)}, acima do limite de ${formatBytes(MAX_FILE_BYTES)} do laboratório`,
    }
  }
  return { ok: true }
}

export type ReadBytesResult =
  | { readonly ok: true; readonly bytes: Uint8Array }
  | { readonly ok: false; readonly reason: string }

/** Lê os bytes localmente. A mensagem de erro é escrita aqui: nunca repete conteúdo do arquivo. */
export async function readFileBytes(file: Blob): Promise<ReadBytesResult> {
  try {
    return { ok: true, bytes: new Uint8Array(await file.arrayBuffer()) }
  } catch {
    return { ok: false, reason: 'o navegador não conseguiu ler o arquivo (permissão, arquivo removido ou alterado)' }
  }
}

const BYTES = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

export function formatBytes(size: number): string {
  if (size < 1024) return `${BYTES.format(size)} B`
  if (size < 1024 * 1024) return `${BYTES.format(size / 1024)} KB`
  return `${BYTES.format(size / (1024 * 1024))} MB`
}
