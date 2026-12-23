import { Button } from '@/components/ui/button'
import { DialogContent } from '@/components/ui/dialog'
import { BETA_VERSION, PRIVACY_POINTS, QUICK_GUIDE } from './beta'

/** Guia rápido, limitações e privacidade, dentro da própria ferramenta. */
export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <DialogContent title="Ajuda do DataWindow Editor" className="max-h-[calc(100dvh-2rem)] sm:max-w-2xl">
      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-5 py-4 text-sm">
        <div>
          <h2 className="text-base font-semibold text-ink">DataWindow Editor — guia rápido</h2>
          <p className="text-ink-muted">Versão {BETA_VERSION} (Beta)</p>
        </div>
        {QUICK_GUIDE.map((section) => (
          <section key={section.title}>
            <h3 className="font-medium text-ink">{section.title}</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-muted">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
        <section>
          <h3 className="font-medium text-ink">Privacidade</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-muted">
            {PRIVACY_POINTS.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>
      <div className="flex justify-end border-t px-4 py-3">
        <Button variant="primary" onClick={onClose}>
          Fechar
        </Button>
      </div>
    </DialogContent>
  )
}
