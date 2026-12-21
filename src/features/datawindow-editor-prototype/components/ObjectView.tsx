import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import type { Border, ButtonObject, ColumnObject, ComputeObject, DemoFont, DemoObject, PictureObject, TextObject } from '../model'

/*
 * Colours are literal, not design tokens: they belong to the document, and the paper
 * looks the same in both themes (doc 07, section 12).
 * The controls only look like their PowerBuilder counterparts: none of them opens, checks or runs anything.
 */
const BORDERS: Record<Border, string> = {
  none: 'transparent',
  line: 'currentColor',
  lowered: '#8a94a1 #dde2e8 #dde2e8 #8a94a1',
  raised: '#f8fafb #9aa4b1 #9aa4b1 #f8fafb',
}

const JUSTIFY = { left: 'flex-start', center: 'center', right: 'flex-end' } as const

const CONTROL_FACE = '#e9edf1'
const CONTROL_EDGE = '#8a94a1'

function fontStyle(font: DemoFont): CSSProperties {
  return {
    fontFamily: `${font.family}, Verdana, sans-serif`,
    fontSize: font.size,
    fontWeight: font.bold ? 700 : 400,
    fontStyle: font.italic ? 'italic' : undefined,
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
    case 'button':
      return <ButtonFace object={object} />
    case 'picture':
      return <PicturePlaceholder object={object} />
    case 'text':
      return (
        <TextBox object={object} multiline={object.multiline}>
          {object.text}
        </TextBox>
      )
    case 'column':
      return <ColumnView object={object} value={value} />
    case 'compute':
      return (
        <TextBox object={object} multiline={object.multiline}>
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

function ColumnView({ object, value }: { object: ColumnObject; value: string }) {
  switch (object.editStyle) {
    case 'CheckBox':
      return (
        <TextBox object={object}>
          <span className="flex items-center gap-1.5">
            <CheckMark checked={value === 'S'} />
            {object.checkboxText}
          </span>
        </TextBox>
      )
    case 'RadioButtons':
      return (
        <TextBox object={object}>
          <span className="flex w-full items-center gap-3">
            {(object.options ?? []).map(option => (
              <span key={option} className="flex items-center gap-1 whitespace-nowrap">
                <RadioMark checked={option === value} />
                {option}
              </span>
            ))}
          </span>
        </TextBox>
      )
    case 'DropDownListBox':
    case 'DropDownDataWindow':
      return (
        <TextBox object={object} multiline={object.multiline}>
          <span className="truncate pr-4">{value}</span>
          <DropDownArrow />
        </TextBox>
      )
    default:
      return (
        <TextBox object={object} multiline={object.multiline}>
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
        // `pre-line` keeps the line breaks written in two-line headings.
        multiline ? 'items-start whitespace-pre-line py-0.5' : 'items-center whitespace-nowrap',
      )}
      style={{
        ...fontStyle(object.font),
        color: object.color,
        background: object.fill ?? undefined,
        justifyContent: JUSTIFY[object.align],
        textAlign: object.align,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: BORDERS[object.border],
      }}
    >
      {children}
    </span>
  )
}

function ButtonFace({ object }: { object: ButtonObject }) {
  return (
    <span
      className="flex h-full w-full items-center justify-center overflow-hidden whitespace-nowrap rounded-[2px] px-2"
      style={{
        ...fontStyle(object.font),
        color: '#1c2430',
        background: 'linear-gradient(#f7f9fb, #e3e8ee)',
        border: `1px solid ${object.isDefault ? '#1c2430' : CONTROL_EDGE}`,
        boxShadow: object.isDefault ? 'inset 0 0 0 1px #8a94a1' : 'inset 0 -1px 0 #c3cad3',
      }}
    >
      {object.text}
    </span>
  )
}

/** No image is loaded: the frame only shows where a picture would be. */
function PicturePlaceholder({ object }: { object: PictureObject }) {
  return (
    <span
      className="relative flex h-full w-full items-center justify-center overflow-hidden"
      style={{ background: '#eef1f5', border: `1px dashed ${CONTROL_EDGE}` }}
      title={object.fileName}
    >
      <svg viewBox="0 0 24 18" className="h-3/5 max-h-10 w-3/5 max-w-14" fill="none" aria-hidden>
        <rect x={0.75} y={0.75} width={22.5} height={16.5} rx={1.5} stroke="#8a94a1" strokeWidth={1.2} />
        <circle cx={7} cy={6} r={2} fill="#a9b2bd" />
        <path d="M2 15 9 9l4 3 3-2 6 5" stroke="#8a94a1" strokeWidth={1.2} strokeLinejoin="round" />
      </svg>
    </span>
  )
}

function CheckMark({ checked }: { checked: boolean }) {
  return (
    <svg viewBox="0 0 13 13" width={13} height={13} fill="none" className="shrink-0">
      <rect x={0.5} y={0.5} width={12} height={12} fill="#fff" stroke={CONTROL_EDGE} />
      {checked && <path d="M3 6.5 5.5 9 10 4" stroke="#1c2430" strokeWidth={1.6} />}
    </svg>
  )
}

function RadioMark({ checked }: { checked: boolean }) {
  return (
    <svg viewBox="0 0 13 13" width={13} height={13} fill="none" className="shrink-0">
      <circle cx={6.5} cy={6.5} r={6} fill="#fff" stroke={CONTROL_EDGE} />
      {checked && <circle cx={6.5} cy={6.5} r={3} fill="#1c2430" />}
    </svg>
  )
}

function DropDownArrow() {
  return (
    <span
      className="absolute inset-y-0 right-0 flex w-4 items-center justify-center"
      style={{ background: CONTROL_FACE, borderLeft: '1px solid #c3cad3' }}
    >
      <svg viewBox="0 0 8 5" width={8} height={5}>
        <path d="M0 0h8L4 5z" fill="#4a5563" />
      </svg>
    </span>
  )
}
