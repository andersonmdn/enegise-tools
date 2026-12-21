import { Link, useLocation } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState } from '@/components/shared/EmptyState'
import { Button } from '@/components/ui/button'
import { PLANNED_TOOLS } from '@/config/tools'

export default function NotFoundPage() {
  const { pathname } = useLocation()
  const planned = PLANNED_TOOLS.find(t => t.path === pathname)

  return (
    <EmptyState
      icon={planned?.icon ?? Compass}
      title={planned ? `${planned.name}: em breve` : 'Página não encontrada'}
      description={
        planned ? 'Esta ferramenta está planejada e ainda não existe.' : 'O endereço não corresponde a nenhuma ferramenta.'
      }
      action={<Button asChild><Link to="/">Ver ferramentas</Link></Button>}
    />
  )
}
