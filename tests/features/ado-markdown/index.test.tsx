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

  it('never shows output of the old text after changing mode within the debounce window', () => {
    render(<AdoMarkdownPage />)
    type('# Oi')
    act(() => { vi.advanceTimersByTime(100) })
    fireEvent.change(screen.getByLabelText('Tipo ADO'), { target: { value: 'wiki' } })
    expect(screen.getByRole('textbox')).toHaveValue('')
    act(() => { vi.advanceTimersByTime(1000) })
    expect(screen.queryByText('<h1>Oi</h1>')).not.toBeInTheDocument()
    expect(screen.queryByText('Convertido')).not.toBeInTheDocument()
    expect(screen.getByText('O resultado aparece aqui')).toBeInTheDocument()
  })
})
