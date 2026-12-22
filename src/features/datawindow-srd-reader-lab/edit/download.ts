/**
 * Único ponto do laboratório que entrega um arquivo ao usuário. O conteúdo vira um Blob na
 * memória da aba e é oferecido por um link temporário (`blob:`), liberado logo depois do clique:
 * nada é enviado, gravado no navegador nem posto na URL da página.
 */
export function downloadBytes(bytes: Uint8Array, fileName: string): void {
  const blob = new Blob([bytes as BlobPart], { type: 'application/octet-stream' })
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
