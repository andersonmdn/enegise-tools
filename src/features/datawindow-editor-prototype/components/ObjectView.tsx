import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import type { Border, ColumnObject, ComputeObject, DemoFont, DemoObject, TextObject } from '../model'

/*
 * Colours are literal, not design tokens: they belong to the document, and the paper
 * looks the same in both themes (doc 07, section 12).
 */
const BORDERS: Record<Border, string> = {
  none: 'transparent',
  line: 'currentColor',
  lowered: '#8a94a1 #dde2e8 #dde2e8 #8a94a1',
  raised: '#f8fafb #9aa4b1 #9aa4b1 #f8fafb',
}

const JUSTIFY = { left: 'flex-start', center: 'center', right: 'flex-end' } as const

function fontStyle(font: DemoFont): CSSProperties {
  return {
    fontFamily: `${font.family}, Verdana, sans-serif`,
    fontSize: font.size,
    fontWeight: font.bold ? 700 : 400,
    lineHeight: 1.2,
  }
}

interface ObjectViewProps {
  object: DemoObject
  /** Displayed content of a Column or Computed Field. */
  value?: string
  /** Layout marks computed fields; Visualizar shows only what would be printed. */
  design?: boolean
}

export function ObjectView({ object, value = '', design = false }: ObjectViewProps) {
  switch (object.kind) {
    case 'line':
      return <span className="block h-full w-full" style={{ background: object.color }} />
    case 'rectangle':
      return (
        <span
          className="block h-full w-full"
          style={{ background: object.fill ?? undefined, border: `1px solid ${object.color}` }}
        />
      )
    case 'groupbox':
      return (
        <span className="relative block h-full w-full" style={{ ...fontStyle(object.font), color: object.color }}>
          <span className="absolute inset-x-0 bottom-0 top-[7px] rounded-[3px]" style={{ border: '1px solid #b4bcc7' }} />
          <span className="absolute left-2 top-0 bg-white px-1">{object.text}</span>
        </span>
      )
    case 'text':
      return <TextBox object={object}>{object.text}</TextBox>
    case 'column':
      return (
        <TextBox object={object} multiline={object.multiline}>
          {object.editStyle === 'CheckBox' ? <CheckMark checked={value === 'S'} /> : value}
          {object.editStyle === 'DropDownListBox' && <DropDownArrow />}
        </TextBox>
      )
    case 'compute':
      return (
        <TextBox object={object}>
          {design && (
            <span
              className={cn(
                'absolute top-0 text-[10px] font-normal italic leading-none opacity-70',
                object.align === 'left' ? 'right-0.5' : 'left-0.5',
              )}
            >
              ƒ
            </span>
          )}
          {value}
        </TextBox>
      )
  }
}

interface TextBoxProps {
  object: TextObject | ColumnObject | ComputeObject
  multiline?: boolean
  children: React.ReactNode
}

function TextBox({ object, multiline = false, children }: TextBoxProps) {
  return (
    <span
      className={cn(
        'relative flex h-full w-full overflow-hidden px-1',
        multiline ? 'items-start whitespace-normal py-0.5' : 'items-center whitespace-nowrap',
      )}
      style={{
        ...fontStyle(object.font),
        color: object.color,
        background: object.fill ?? undefined,
        justifyContent: JUSTIFY[object.align],
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: BORDERS[object.border],
      }}
    >
      {children}
    </span>
  )
}

function CheckMark({ checked }: { checked: boolean }) {
  return (
    <svg viewBox="0 0 13 13" width={13} height={13} fill="none">
      <rect x={0.5} y={0.5} width={12} height={12} fill="#fff" stroke="#8a94a1" />
      {checked && <path d="M3 6.5 5.5 9 10 4" stroke="#1c2430" strokeWidth={1.6} />}
    </svg>
  )
}

function DropDownArrow() {
  return (
    <span
      className="absolute inset-y-0 right-0 flex w-4 items-center justify-center"
      style={{ background: '#e9edf1', borderLeft: '1px solid #c3cad3' }}
    >
      <svg viewBox="0 0 8 5" width={8} height={5}>
        <path d="M0 0h8L4 5z" fill="#4a5563" />
      </svg>
    </span>
  )
}
