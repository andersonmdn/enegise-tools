import { Component } from 'react'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from './EmptyState'

/** Also covers a tool's chunk failing to load, e.g. in a tab left open across a deploy. */
export class ErrorBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <EmptyState
        icon={TriangleAlert}
        title="Não foi possível abrir esta página"
        description="Recarregue para buscar a versão mais recente."
        action={<Button variant="primary" onClick={() => window.location.reload()}>Recarregar</Button>}
      />
    )
  }
}
