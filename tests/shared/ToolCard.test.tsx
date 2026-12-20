import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ToolCard } from '@/components/shared/ToolCard'
import { FileText } from 'lucide-react'
import type { Tool } from '@/config/tools'

const availableTool: Tool = {
  id: 'test-tool',
  name: 'Test Tool',
  description: 'A test tool',
  category: 'development',
  icon: FileText,
  path: '/tools/test-tool',
  status: 'available',
  keywords: [],
}

const devTool: Tool = { ...availableTool, id: 'dev-tool', status: 'in-development' }

function wrap(ui: React.ReactElement) {
  return render(<MemoryRouter>{ui}</MemoryRouter>)
}

describe('ToolCard', () => {
  it('renders tool name and description', () => {
    wrap(<ToolCard tool={availableTool} />)
    expect(screen.getByText('Test Tool')).toBeInTheDocument()
    expect(screen.getByText('A test tool')).toBeInTheDocument()
  })

  it('available tool renders as a link', () => {
    wrap(<ToolCard tool={availableTool} />)
    expect(screen.getByRole('link')).toHaveAttribute('href', '/tools/test-tool')
  })

  it('in-development tool shows badge', () => {
    wrap(<ToolCard tool={devTool} />)
    expect(screen.getByText('Em breve')).toBeInTheDocument()
  })

  it('in-development tool is not a link', () => {
    wrap(<ToolCard tool={devTool} />)
    expect(screen.queryByRole('link')).toBeNull()
  })
})
