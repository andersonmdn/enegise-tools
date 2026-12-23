import type { LabLoad } from '../read/load'
import { FileSummary } from './FileSummary'
import { statusTitle } from './status'

type Failure = Exclude<LabLoad, { status: 'loaded' }>

const COUNT = new Intl.NumberFormat('pt-BR')

/** Arquivo que não virou documento: explica o motivo e nunca mostra uma visualização parcial. */
export function LoadFailure({ result }: { result: Failure }) {
  const tone = result.status === 'empty' ? 'border-warning/40 bg-warning/10' : 'border-danger/40 bg-danger/10'
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-auto px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,3fr)_minmax(18rem,2fr)]">
      <div role="alert" className={`h-fit rounded-lg border p-4 text-ink ${tone}`}>
        <h2 className={`font-medium ${result.status === 'empty' ? 'text-warning' : 'text-danger'}`}>{statusTitle(result)}</h2>
        <FailureBody result={result} />
      </div>
      <section aria-label="Arquivo" className="h-fit rounded-lg border border-line bg-surface">
        <FileSummary result={result} />
      </section>
    </div>
  )
}

function FailureBody({ result }: { result: Failure }) {
  switch (result.status) {
    case 'read-error':
      return <p className="mt-2">Não foi possível ler o arquivo: {result.reason}.</p>
    case 'encoding-error':
      return (
        <>
          <p className="mt-2">O arquivo não está numa codificação de texto reconhecida: {result.reason}</p>
          <p className="mt-2 text-ink-muted">
            A ferramenta aceita UTF-8 (com ou sem BOM) e UTF-16 LE ou BE com BOM. Não há conversão automática: uma
            codificação não identificada com segurança não é presumida.
          </p>
        </>
      )
    case 'empty':
      return <p className="mt-2">O arquivo não tem conteúdo para interpretar.</p>
    case 'syntax-error': {
      const { error } = result
      return (
        <>
          <p className="mt-2">O arquivo não pôde ser interpretado pela implementação atual do parser.</p>
          <p className="mt-2 text-ink-muted">
            Confira se o arquivo foi exportado pelo PowerBuilder (Export Syntax ou biblioteca) e não foi alterado à mão. Alguns
            estilos de DataWindow ainda não são lidos; nesse caso, nada é mostrado para evitar um desenho incompleto.
          </p>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm text-ink-muted">Detalhes técnicos</summary>
          {error.line !== null && error.column !== null && (
            <p className="mt-2">
              Posição: <strong>linha {COUNT.format(error.line)}, coluna {COUNT.format(error.column)}</strong>
            </p>
          )}
          <p className="code-text mt-2 break-words rounded bg-surface/60 p-2">{error.message}</p>
          {error.parserLimit && (
            <div className="mt-3 rounded border border-warning/40 bg-warning/10 p-2">
              <p className="font-medium text-warning">Limitação conhecida do parser</p>
              <p className="mt-1">{error.parserLimit}</p>
            </div>
          )}
          <p className="mt-2 text-ink-muted">
            Nenhuma visualização parcial é mostrada: o parser não devolve árvore incompleta. A coluna conta caracteres a
            partir de 1 e pode diferir da de um editor de texto em linhas com tabulação.
          </p>
          </details>
        </>
      )
    }
  }
}
