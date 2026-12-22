import { useCallback, useRef, useState, type DragEvent } from 'react'
import { FileUp, FolderOpen, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from './components/ConfirmDialog'
import { DocumentBar } from './components/DocumentBar'
import { LoadFailure } from './components/LoadFailure'
import { Workspace } from './components/Workspace'
import type { DocumentStatus } from './use-editor'
import { useLabSession, type LabState } from './use-lab-session'

/** Ação adiada até o usuário confirmar o descarte das alterações não exportadas. */
type Pending = { readonly kind: 'close' } | { readonly kind: 'choose' } | { readonly kind: 'open'; readonly files: File[] }

/**
 * Laboratório experimental: abre um `.srd` local, interpreta com o parser existente e permite
 * editar valores de atributos e exportar um novo `.srd`, tudo neste navegador.
 */
export default function SrdReaderLabPage() {
  const { state, open, close } = useLabSession()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  // Atualizado pelo editor; só "modificado" pede confirmação.
  const status = useRef<DocumentStatus | null>(null)
  const onStatusChange = useCallback((next: DocumentStatus) => {
    status.current = next
  }, [])

  const hasDocument = state.phase === 'done' && state.result.status === 'loaded'
  const isDirty = () => hasDocument && status.current === 'modified'

  function run(action: Pending) {
    if (action.kind === 'close') {
      status.current = null
      close()
    } else if (action.kind === 'choose') inputRef.current?.click()
    else {
      status.current = null
      void open(action.files)
    }
  }

  function request(action: Pending) {
    if (isDirty()) setPending(action)
    else run(action)
  }

  function onDrop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    request({ kind: 'open', files: [...event.dataTransfer.files] })
  }

  return (
    <div
      className="relative flex h-full min-h-[480px] flex-col"
      onDragOver={(event) => {
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false)
      }}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".srd"
        aria-label="Arquivo SRD"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])]
          // Libera a referência ao arquivo e permite reabrir o mesmo arquivo.
          event.target.value = ''
          if (files.length > 0) {
            status.current = null
            void open(files)
          }
        }}
      />

      {state.phase === 'done' && state.result.status === 'loaded' ? (
        <Workspace
          key={state.id}
          result={state.result}
          onOpen={() => request({ kind: 'choose' })}
          onClose={() => request({ kind: 'close' })}
          onStatusChange={onStatusChange}
        />
      ) : (
        <>
          <DocumentBar
            fileName={currentFileName(state)}
            status={null}
            canClose={state.phase !== 'idle'}
            onOpen={() => request({ kind: 'choose' })}
            onClose={() => request({ kind: 'close' })}
          />
          <Body state={state} onChoose={() => request({ kind: 'choose' })} />
        </>
      )}

      {dragging && (
        <div className="pointer-events-none absolute inset-2 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-accent/10 text-ink">
          Solte o arquivo .srd para abrir
        </div>
      )}

      <ConfirmDialog
        open={pending !== null}
        title="Descartar alterações não exportadas?"
        message="O documento tem alterações que não estão em nenhum arquivo exportado. Se continuar, elas serão perdidas; o arquivo original não foi alterado."
        confirmLabel={pending?.kind === 'close' ? 'Descartar e fechar' : 'Descartar e abrir outro'}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const action = pending
          setPending(null)
          if (action) run(action)
        }}
      />
    </div>
  )
}

function currentFileName(state: LabState): string | null {
  if (state.phase === 'processing') return state.file.name
  if (state.phase === 'done') return state.result.file.name
  return null
}

function Body({ state, onChoose }: { state: LabState; onChoose: () => void }) {
  switch (state.phase) {
    case 'idle':
      return <Welcome onChoose={onChoose} />
    case 'rejected':
      return (
        <div className="flex min-h-0 flex-1 flex-col">
          <div role="alert" className="mx-4 mt-4 rounded-lg border border-danger/40 bg-danger/10 p-4 text-ink md:mx-6">
            <p className="font-medium text-danger">Arquivo não aberto</p>
            <p className="mt-1">
              {state.file ? <span className="break-all">{state.file.name}: </span> : null}
              {state.reason}. Nada foi lido.
            </p>
          </div>
          <Welcome onChoose={onChoose} />
        </div>
      )
    case 'processing':
      return (
        <p role="status" className="flex items-center gap-2 px-4 py-6 text-ink-muted md:px-6">
          <Loader2 aria-hidden className="size-4 animate-spin" />
          Lendo e interpretando {state.file.name}…
        </p>
      )
    case 'done':
      // Documento carregado é tratado pela página; aqui só as falhas.
      return state.result.status === 'loaded' ? null : <LoadFailure key={state.id} result={state.result} />
  }
}

function Welcome({ onChoose }: { onChoose: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 py-12 text-center">
      <FileUp aria-hidden className="size-8 text-ink-faint" />
      <div className="max-w-[70ch] space-y-2">
        <h2 className="text-base font-semibold text-ink">Abra um arquivo .srd deste computador</h2>
        <p className="text-ink-muted">
          Selecione ou arraste um DataWindow exportado pelo PowerBuilder. O arquivo é lido, interpretado e editado só neste
          navegador, pelo parser do EnergiseTools. As alterações ficam numa cópia de trabalho; o arquivo original não é
          alterado, e a exportação gera um arquivo novo, baixado por você. Nada é enviado nem gravado no navegador.
        </p>
        <p className="text-ink-muted">
          A página é carregada de uma hospedagem pública (GitHub Pages), e extensões do navegador podem ler o que está na
          tela. Não abra conteúdo corporativo sem que a política da empresa permita. A edição é experimental: um arquivo
          exportado não comprova compatibilidade nem fidelidade visual com o PowerBuilder.
        </p>
      </div>
      <Button variant="primary" onClick={onChoose} className="mt-2">
        <FolderOpen aria-hidden />
        Selecionar arquivo .srd
      </Button>
    </div>
  )
}
