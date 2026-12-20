export type ConversionDirection = 'md-to-ado' | 'ado-to-md'
export type ConversionType = 'work-item' | 'wiki'

export interface ConversionMode {
  direction: ConversionDirection
  type: ConversionType
}

export type ConversionResult =
  | { ok: true; value: string }
  | { ok: false; error: string }

export const DEFAULT_MODE: ConversionMode = {
  direction: 'md-to-ado',
  type: 'work-item',
}
