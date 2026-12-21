import type { SrdValidation } from '../validate'

interface ValidationResultProps {
  result: SrdValidation | null
}

const MS = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const COUNT = new Intl.NumberFormat('pt-BR')

/** Mostra só contagens e posições. Nunca recebe nem exibe o texto validado. */
export function ValidationResult({ result }: ValidationResultProps) {
  return (
    <section aria-labelledby="srd-result-title" className="flex min-h-0 flex-col">
      <h2 id="srd-result-title" className="font-medium text-ink">Resultado</h2>
      <div aria-live="polite" className="mt-2">
        <ResultBody result={result} />
      </div>
    </section>
  )
}

function ResultBody({ result }: ValidationResultProps) {
  if (result === null) {
    return <p className="text-ink-muted">Cole o conteúdo do SRD e selecione Validar SRD.</p>
  }

  if (result.status === 'empty') {
    return <p className="text-ink-muted">Nada para validar: o texto está vazio.</p>
  }

  if (result.status === 'invalid') {
    return (
      <div role="alert" className="rounded-lg border border-danger/40 bg-danger/10 p-4 text-ink">
        <p className="font-medium text-danger">Sintaxe não aceita pelo parser</p>
        {result.position ? (
          <p className="mt-2">
            O texto deixa de formar uma instrução SRD reconhecida na{' '}
            <strong>linha {COUNT.format(result.position.line)}, coluna {COUNT.format(result.position.column)}</strong>.
          </p>
        ) : (
          <p className="mt-2">Não foi possível analisar o texto. A posição do problema não está disponível.</p>
        )}
        <p className="mt-2 text-ink-muted">
          Confira essa região no texto original. A coluna conta caracteres a partir de 1 e pode diferir da mostrada
          por um editor de texto em linhas com tabulação ou emoji.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-line bg-surface p-4 text-ink">
      <p className="font-medium text-success">Sintaxe aceita pelo parser</p>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
        <dt className="text-ink-muted">Instruções identificadas</dt>
        <dd>{COUNT.format(result.statements)}</dd>
        <dt className="text-ink-muted">Instruções preservadas como conteúdo bruto</dt>
        <dd>{COUNT.format(result.rawStatements)}</dd>
        <dt className="text-ink-muted">Atributos com valor preservado</dt>
        <dd>{COUNT.format(result.attributes)}</dd>
        <dt className="text-ink-muted">Comparação textual</dt>
        <dd className={result.textMatches ? 'text-success' : 'text-danger'}>
          {result.textMatches
            ? 'Texto reconstruído idêntico ao original'
            : `Texto reconstruído diferente a partir da linha ${COUNT.format(result.firstDifference?.line ?? 0)}, coluna ${COUNT.format(result.firstDifference?.column ?? 0)}`}
        </dd>
        <dt className="text-ink-muted">Tempo de processamento</dt>
        <dd>{MS.format(result.elapsedMs)} ms</dd>
      </dl>
      <p className="mt-3 text-ink-muted">
        Conteúdo bruto são instruções que o parser guarda sem dividir: release, linhas $PBExport…$ e valores
        posicionais, como os de <code>data(…)</code>. A comparação é feita entre textos, não entre bytes: não confere
        codificação, BOM nem a igualdade binária do arquivo. O navegador converte as quebras de linha coladas (CRLF)
        em LF antes da validação, então os finais de linha originais também não são conferidos.
      </p>
    </div>
  )
}
