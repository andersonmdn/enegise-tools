import { Button } from '@/components/ui/button'
import { DialogContent } from '@/components/ui/dialog'
import { BUILD_INFO, type BuildOrigin } from '../build-info'
import { BETA_VERSION, QUICK_GUIDE, RELEASE_NOTES } from './beta'

const DATE = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

/** De onde veio este código. A versão identifica o código; o sucesso do deploy é verificado à parte. */
const ORIGIN_LABEL: Record<BuildOrigin, string> = {
  dev: 'Servidor de desenvolvimento local: não é a versão publicada.',
  ci: 'Compilado pelo GitHub Actions.',
  'local-build': 'Compilado neste computador, fora do GitHub Actions: não é a versão publicada.',
}

/** Versão, build, data de compilação, notas desta versão e limitações conhecidas. */
export function AboutDialog({ onClose }: { onClose: () => void }) {
  const built = BUILD_INFO.builtAt ? new Date(BUILD_INFO.builtAt) : null
  const limitations = QUICK_GUIDE.find((section) => section.title === 'Limitações conhecidas')
  return (
    <DialogContent title="Sobre esta versão" className="max-h-[calc(100dvh-2rem)] sm:max-w-lg">
      <div className="min-h-0 flex-1 space-y-4 overflow-auto px-5 py-4 text-sm">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
          <dt className="text-ink-muted">Versão</dt>
          <dd className="font-mono text-ink">{BETA_VERSION}</dd>
          <dt className="text-ink-muted">Build</dt>
          <dd className="text-ink">
            <span className="font-mono">{BUILD_INFO.commit ?? 'não identificado'}</span>
            {BUILD_INFO.dirty && <span className="block text-xs text-warning">com alterações locais não commitadas</span>}
          </dd>
          <dt className="text-ink-muted">Compilado em</dt>
          <dd className="text-ink">{built && !Number.isNaN(built.getTime()) ? DATE.format(built) : 'não informado'}</dd>
          <dt className="text-ink-muted">Origem</dt>
          <dd className="text-ink">{ORIGIN_LABEL[BUILD_INFO.origin]}</dd>
        </dl>
        {RELEASE_NOTES && RELEASE_NOTES.sections.length > 0 && (
          <section aria-label="Novidades desta versão">
            <h3 className="font-medium text-ink">Novidades desta versão</h3>
            {RELEASE_NOTES.sections.map((section) => (
              <div key={section.title} className="mt-2">
                <h4 className="text-xs font-medium uppercase tracking-wide text-ink-faint">{section.title}</h4>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-muted">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        )}
        {limitations && (
          <section aria-label="Limitações conhecidas">
            <h3 className="font-medium text-ink">Limitações conhecidas</h3>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-muted">
              {limitations.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <div className="flex justify-end border-t px-5 py-3">
        <Button size="sm" variant="primary" onClick={onClose}>
          Fechar
        </Button>
      </div>
    </DialogContent>
  )
}
