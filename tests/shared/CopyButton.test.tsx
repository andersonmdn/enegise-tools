import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CopyButton } from '@/components/shared/CopyButton'

describe('CopyButton', () => {
  beforeEach(() => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    })
  })

  it('renders copy label by default', () => {
    render(<CopyButton text="hello" />)
    expect(screen.getByRole('button', { name: /copiar/i })).toBeInTheDocument()
  })

  it('calls clipboard.writeText with the text prop', async () => {
    render(<CopyButton text="hello world" />)
    await userEvent.click(screen.getByRole('button'))
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('hello world')
  })

  it('shows "Copiado!" after clicking', async () => {
    render(<CopyButton text="hello" />)
    await userEvent.click(screen.getByRole('button'))
    expect(screen.getByText(/copiado/i)).toBeInTheDocument()
  })
})
