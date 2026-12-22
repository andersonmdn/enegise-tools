import { Download } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { KIT_SCENARIOS, kitUrl } from './scenarios'

/**
 * Página do kit de validação da etapa 7: só links para downloads estáticos publicados com a
 * aplicação. Não recebe arquivos, não lê nada do usuário e não mostra resultados: os resultados
 * são anotados por quem executa o roteiro no PowerBuilder.
 */
export default function SrdValidationKitPage() {
  const base = import.meta.env.BASE_URL
  return (
    <div className="flex h-full min-h-[480px] flex-col">
      <PageHeader
        title="Kit de validação do Laboratório de SRD (etapa 7)"
        description="Arquivos SRD sintéticos para importar no PowerBuilder 2022 R3 e conferir as operações do laboratório"
      />
      <div className="space-y-3 border-t px-4 py-3 text-ink-muted md:px-6">
        <p className="max-w-[90ch]">
          Todos os arquivos são inventados: DataWindow External, sem banco, sem SQL e sem dados reais. Estão em UTF-16 LE com
          BOM e CRLF, como as exportações do PowerBuilder 2022. Nenhum cenário foi executado no PowerBuilder ainda: a
          compatibilidade só existe depois do roteiro.
        </p>
        <ol className="max-w-[90ch] list-decimal space-y-1 pl-5">
          <li>Baixar o arquivo do cenário e importar no PowerBuilder com um nome de objeto novo (Import).</li>
          <li>Abrir o mesmo arquivo no Laboratório de SRD, fazer só a operação indicada e exportar com o nome sugerido.</li>
          <li>Importar o arquivo exportado e conferir. Anotar separadamente: importação aceita ou recusada; diferenças no Painter; diferenças só na Preview.</li>
        </ol>
      </div>
      <ul className="grid gap-4 border-t px-4 py-4 md:px-6 xl:grid-cols-2" aria-label="Cenários">
        {KIT_SCENARIOS.map((scenario) => (
          <li key={scenario.number} className="space-y-2 rounded-md border border-line bg-surface p-4" data-testid="kit-scenario">
            <h2 className="font-semibold text-ink">
              {scenario.number} — {scenario.title}
            </h2>
            <p>{scenario.objective}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="font-medium text-ink">No laboratório</dt>
              <dd>
                {scenario.labAction} Exportar como <code>{scenario.exportName}</code>.
              </dd>
              <dt className="font-medium text-ink">Esperado</dt>
              <dd>{scenario.expected}</dd>
              <dt className="font-medium text-ink">Observar</dt>
              <dd>{scenario.observe}</dd>
            </dl>
            <div className="flex flex-wrap gap-2 pt-1">
              {[{ file: scenario.file, label: scenario.file }, ...(scenario.extras ?? [])].map((link) => (
                <a
                  key={link.file}
                  href={kitUrl(base, link.file)}
                  download={link.file}
                  className="focus-ring inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-sm text-ink hover:bg-raised"
                >
                  <Download aria-hidden className="size-4" />
                  {link.label}
                </a>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}
