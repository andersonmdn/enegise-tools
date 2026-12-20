import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AdoMarkdownPage from '@/features/ado-markdown'

function type(value: string) {
  fireEvent.change(screen.getByRole('textbox'), { target: { value } })
}

describe('AdoMarkdownPage', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('converts after the 300ms debounce, not before', () => {
    render(<AdoMarkdownPage />)
    type('# Oi')
    act(() => { vi.advanceTimersByTime(299) })
    expect(screen.queryByText('<h1>Oi</h1>')).not.toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(1) })
    expect(screen.getByText('<h1>Oi</h1>')).toBeInTheDocument()
    expect(screen.getByText('Convertido')).toBeInTheDocument()
  })

  it('hides "Convertido" after 1500ms', () => {
    render(<AdoMarkdownPage />)
    type('# Oi')
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.getByText('Convertido')).toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(1500) })
    expect(screen.queryByText('Convertido')).not.toBeInTheDocument()
  })

  it('clears output immediately when input is cleared', () => {
    render(<AdoMarkdownPage />)
    type('# Oi')
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.getByText('<h1>Oi</h1>')).toBeInTheDocument()
    type('')
    expect(screen.queryByText('<h1>Oi</h1>')).not.toBeInTheDocument()
    expect(screen.queryByText('Convertido')).not.toBeInTheDocument()
  })

  it('keeps the typed text when the ADO type changes and converts it right away', () => {
    render(<AdoMarkdownPage />)
    type('# Oi')
    act(() => { vi.advanceTimersByTime(300) })
    fireEvent.click(screen.getByLabelText('Wiki'))
    expect(screen.getByRole('textbox')).toHaveValue('# Oi')
    expect(screen.queryByText('<h1>Oi</h1>')).not.toBeInTheDocument()
    expect(screen.getByText('# Oi', { selector: 'pre' })).toBeInTheDocument()
  })

  it('keeps the typed text when the direction changes and goes back to Work Item', () => {
    render(<AdoMarkdownPage />)
    type('<h1>Oi</h1>')
    fireEvent.click(screen.getByLabelText('Wiki'))
    fireEvent.click(screen.getByLabelText('ADO → Markdown'))
    expect(screen.getByLabelText('Work Item')).toBeChecked()
    expect(screen.getByRole('textbox')).toHaveValue('<h1>Oi</h1>')
    expect(screen.getByText('# Oi', { selector: 'pre' })).toBeInTheDocument()
  })

  it('keeps the text after switching through every mode and back', () => {
    render(<AdoMarkdownPage />)
    type('# Oi')
    for (const label of ['Wiki', 'ADO → Markdown', 'Wiki', 'Markdown → ADO']) {
      fireEvent.click(screen.getByLabelText(label))
    }
    expect(screen.getByRole('textbox')).toHaveValue('# Oi')
    expect(screen.getByText('<h1>Oi</h1>')).toBeInTheDocument()
  })

  it('never converts outdated text when the mode changes within the debounce window', () => {
    render(<AdoMarkdownPage />)
    type('# Antigo')
    act(() => { vi.advanceTimersByTime(300) })
    type('# Novo')
    act(() => { vi.advanceTimersByTime(100) })
    fireEvent.click(screen.getByLabelText('Wiki'))
    expect(screen.getByText('# Novo', { selector: 'pre' })).toBeInTheDocument()
    expect(screen.queryByText('# Antigo')).not.toBeInTheDocument()
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.getByText('# Novo', { selector: 'pre' })).toBeInTheDocument()
  })

  it('explains a conversion failure and recovers when the text is edited', () => {
    const tooDeep = '>'.repeat(20000) + ' a'
    render(<AdoMarkdownPage />)
    type(tooDeep)
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível converter este texto')

    fireEvent.click(screen.getByRole('button', { name: 'Editar entrada' }))
    expect(screen.getByRole('textbox')).toHaveFocus()
    expect(screen.getByRole('textbox')).toHaveValue(tooDeep)

    type('# Oi')
    act(() => { vi.advanceTimersByTime(300) })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByText('<h1>Oi</h1>')).toBeInTheDocument()
  })
})
