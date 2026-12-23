/**
 * Único ponto do laboratório que entrega um arquivo ao usuário. O conteúdo vira um Blob na
 * memória da aba e é oferecido por um link temporário (`blob:`), liberado logo depois do clique:
 * nada é enviado, gravado no navegador nem posto na URL da página.
 */
export function downloadBytes(bytes: Uint8Array, fileName: string): void {
  downloadBlob(new Blob([bytes as BlobPart], { type: 'application/octet-stream' }), fileName)
}

/** O mesmo caminho para um Blob já pronto (imagem PNG gerada na aba). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.append(anchor)
  try {
    anchor.click()
  } finally {
    anchor.remove()
    // Liberado depois que o navegador iniciou o download.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

/**
 * Nome seguro para a imagem: só o nome-base do arquivo aberto (sem pastas), com caracteres
 * simples, e um sufixo fixo. Nada do conteúdo do documento entra no nome.
 */
export function imageFileName(originalName: string, extension: 'png'): string {
  const base = originalName.split(/[\\/]/).pop() ?? ''
  const stem = base.replace(/\.srd$/i, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60)
  return `${stem || 'datawindow'}_visualizacao.${extension}`
}
