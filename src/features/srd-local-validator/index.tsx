import { useRef, useState } from 'react'
import { Eraser, ShieldCheck } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { ValidationResult } from './components/ValidationResult'
import { validateSrd, type SrdValidation } from './validate'

const LOCAL_NOTICE = 'VALIDAÇÃO LOCAL — O TEXTO NÃO É ENVIADO — SEM VALIDAÇÃO BYTE A BYTE'

/**
 * Valida a sintaxe de um SRD colado, só na memória da aba. O texto fica apenas no estado deste
 * componente: nada é enviado, gravado, registrado ou posto na URL, e sai da memória da página
 * ao limpar ou ao sair da tela.
 */
export default function SrdLocalValidatorPage() {
  const [text, setText] = useState('')
  const [result, setResult] = useState<SrdValidation | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  function edit(value: string) {
    setText(value)
    // Um resultado antigo não descreve o texto editado.
    setResult(null)
  }

  function clear() {
    setText('')
    setResult(null)
    textareaRef.current?.focus()
  }

  return (
    <div className="flex h-full min-h-[480px] flex-col">
      <PageHeader
        title="Validador Local de SRD"
        description="Confere se o texto de um DataWindow exportado pelo PowerBuilder é aceito pelo parser do EnergiseTools"
      />

      <div className="shrink-0 space-y-2 border-t px-4 py-3 md:px-6">
        <p className="flex items-center gap-2 text-xs font-semibold tracking-wide text-warning">
          <ShieldCheck aria-hidden className="size-4 shrink-0" />
          {LOCAL_NOTICE}
        </p>
        <p className="max-w-[90ch] text-ink-muted">
          A análise roda só neste navegador: a ferramenta não envia nem grava o texto e deixa de mantê-lo ao limpar ou
          sair da tela. A página, porém, é carregada de uma hospedagem pública (GitHub Pages), e extensões instaladas no
          navegador podem ler o que estiver na tela. Não cole conteúdo corporativo enquanto a política da empresa não
          permitir expressamente. O resultado não certifica segurança nem compatibilidade com o PowerBuilder.
        </p>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 border-t px-4 py-4 md:px-6 lg:grid-cols-[minmax(0,3fr)_minmax(18rem,2fr)]">
        <div className="flex min-h-[18rem] min-w-0 flex-col gap-3">
          <label htmlFor="srd-input" className="font-medium text-ink">
            Conteúdo do SRD
          </label>
          <textarea
            id="srd-input"
            ref={textareaRef}
            value={text}
            onChange={(e) => edit(e.target.value)}
            placeholder="Cole aqui o texto do SRD exportado…"
            // Corretores e extensões de escrita podem enviar o texto para fora do navegador.
            spellCheck={false}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            data-gramm="false"
            data-gramm_editor="false"
            data-enable-grammarly="false"
            className="code-text focus-ring min-h-[16rem] w-full flex-1 resize-y rounded-md border border-line bg-surface p-3 text-ink placeholder:text-ink-faint coarse:text-base"
          />
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => setResult(validateSrd(text))}>
              Validar SRD
            </Button>
            <Button onClick={clear} disabled={text === '' && result === null}>
              <Eraser aria-hidden />
              Limpar
            </Button>
          </div>
        </div>

        <ValidationResult result={result} />
      </div>
    </div>
  )
}
