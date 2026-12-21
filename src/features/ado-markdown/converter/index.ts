import type { ConversionMode, ConversionResult } from '../types'
import { mdToWiki } from './md-to-wiki'
import { mdToWorkItem } from './md-to-work-item'
import { wikiToMd } from './wiki-to-md'
import { workItemToMd } from './work-item-to-md'

export function convert(input: string, mode: ConversionMode): ConversionResult {
  if (!input.trim()) return { ok: true, value: '' }

  try {
    let value: string
    if (mode.direction === 'md-to-ado' && mode.type === 'work-item') {
      value = mdToWorkItem(input)
    } else if (mode.direction === 'md-to-ado' && mode.type === 'wiki') {
      value = mdToWiki(input)
    } else if (mode.direction === 'ado-to-md' && mode.type === 'work-item') {
      value = workItemToMd(input)
    } else {
      value = wikiToMd(input)
    }
    return { ok: true, value }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erro desconhecido na conversão'
    return { ok: false, error: message }
  }
}
