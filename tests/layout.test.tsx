import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from '@/app/App'
import { PLANNED_TOOLS } from '@/config/tools'

describe('App shell', () => {
  // The converter page is lazy. Loading the module here leaves nothing but rendering to wait for below,
  // however busy the machine is.
  beforeAll(() => import('@/features/ado-markdown'))

  beforeEach(() => {
    localStorage.clear()
    window.location.hash = '#/'
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('min-width'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
  })

  it('links available tools and lists planned ones without links', async () => {
    render(<App />)
    const nav = screen.getByRole('navigation')
    expect(within(nav).getAllByRole('link').map(a => a.textContent)).toEqual(['Início', 'Conversor ADO ↔ Markdown'])

    await userEvent.click(within(nav).getByRole('button', { name: /planejadas/i }))
    expect(within(nav).getAllByRole('listitem')).toHaveLength(PLANNED_TOOLS.length)
    expect(within(nav).getByText('Formatador JSON').closest('a')).toBeNull()
  })

  it('collapses with Ctrl+B and remembers the choice', async () => {
    const { unmount } = render(<App />)
    await userEvent.keyboard('{Control>}b{/Control}')
    expect(screen.getByRole('button', { name: 'Expandir barra lateral' })).toBeInTheDocument()
    unmount()
    render(<App />)
    expect(screen.getByRole('button', { name: 'Expandir barra lateral' })).toBeInTheDocument()
  })

  it('opens a tool from Ctrl+K using only the keyboard', async () => {
    render(<App />)
    await userEvent.keyboard('{Control>}k{/Control}')
    await userEvent.type(screen.getByRole('combobox'), 'azure{Enter}')
    expect(await screen.findByRole('heading', { name: 'Conversor ADO ↔ Markdown' })).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('explains that a planned tool is not available yet', () => {
    window.location.hash = '#/tools/json-formatter'
    render(<App />)
    expect(screen.getByRole('heading', { name: 'Formatador JSON: em breve' })).toBeInTheDocument()
  })

  it('opens the local SRD validator only by its address, outside the menu and the search', async () => {
    window.location.hash = '#/prototypes/srd-local-check'
    render(<App />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Validador Local de SRD' })).toBeInTheDocument()
    expect(within(screen.getByRole('navigation')).queryByText(/SRD/)).toBeNull()

    await userEvent.keyboard('{Control>}k{/Control}')
    await userEvent.type(screen.getByRole('combobox'), 'SRD')
    expect(within(screen.getByRole('dialog')).queryByRole('option', { name: /SRD/ })).toBeNull()
  })

  it('opens the SRD reader lab only by its address, outside the menu and the search', async () => {
    window.location.hash = '#/prototypes/srd-reader-lab'
    render(<App />)
    expect(await screen.findByRole('heading', { level: 1, name: 'Editor de SRD' })).toBeInTheDocument()
    expect(screen.getByText('Editor de SRD (laboratório)')).toBeInTheDocument()
    expect(within(screen.getByRole('navigation')).queryByText(/SRD/)).toBeNull()

    await userEvent.keyboard('{Control>}k{/Control}')
    await userEvent.type(screen.getByRole('combobox'), 'SRD')
    expect(within(screen.getByRole('dialog')).queryByRole('option', { name: /SRD/ })).toBeNull()
  })
})
