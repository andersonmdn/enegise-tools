import { Button } from '@/components/ui/button'

interface ConversionErrorProps {
  detail: string
  onEditInput: () => void
}

export function ConversionError({ detail, onEditInput }: ConversionErrorProps) {
  return (
    <div role="alert" className="max-w-[60ch] rounded-lg border border-danger/40 bg-danger/10 p-4 text-ink">
      <p className="font-medium text-danger">Não foi possível converter este texto</p>
      <p className="mt-2">
        Isso costuma acontecer com níveis demais de aninhamento: citações, listas ou tags umas dentro das outras.
        Reduza os níveis ou converta um trecho por vez.
      </p>
      <p className="mt-2">Seu texto continua na entrada. A conversão roda de novo assim que você editar.</p>
      <p className="mt-3 break-words font-mono text-xs text-ink-muted">Detalhe técnico: {detail}</p>
      <Button size="sm" onClick={onEditInput} className="mt-4">Editar entrada</Button>
    </div>
  )
}
