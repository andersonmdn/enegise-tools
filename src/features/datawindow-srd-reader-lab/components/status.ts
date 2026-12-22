import { hasLimitations } from '../model/labels'
import type { LabLoad } from '../read/load'

/** Estado final mostrado na tela para cada resultado. */
export function statusTitle(result: LabLoad): string {
  switch (result.status) {
    case 'read-error':
      return 'Erro de leitura'
    case 'encoding-error':
      return 'Erro de codificação'
    case 'empty':
      return 'Arquivo vazio'
    case 'syntax-error':
      return 'Erro de parsing'
    case 'loaded':
      return hasLimitations(result.document) ? 'Documento carregado com limitações' : 'Documento carregado'
  }
}
