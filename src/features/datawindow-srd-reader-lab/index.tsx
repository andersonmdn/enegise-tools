import { useCallback, useRef, useState, type DragEvent } from 'react'
import { FileUp, FolderOpen, Loader2, ShieldCheck } from 'lucide-react'
import { Dialog } from '@/components/ui/dialog'
import { BETA_VERSION, PRIVACY_POINTS } from './components/beta'
import { AboutDialog } from './components/AboutDialog'
import { ConfirmDialog } from './components/ConfirmDialog'
import { DocumentBar, type WorkspaceMode } from './components/DocumentBar'
import { HelpDialog } from './components/HelpDialog'
import { LoadFailure } from './components/LoadFailure'
import { DEFAULT_PANEL_WIDTHS, type PanelWidths } from './components/panel-widths'
import { Workspace, type DetailLevel } from './components/Workspace'
import type { DocumentStatus } from './use-editor'
import { useLabSession, type LabState } from './use-lab-session'

/** Ação adiada até o usuário confirmar o descarte das alterações não exportadas. */
type Pending = { readonly kind: 'close' } | { readonly kind: 'choose' } | { readonly kind: 'open'; readonly files: File[] }

/**
 * DataWindow Editor (Beta): abre um `.srd` local, interpreta com o parser existente e mostra o
 * DataWindow para consulta, apresentação, imagem e impressão. A edição e a exportação de SRD
 * continuam disponíveis como recurso experimental (modo Editar). Tudo neste navegador.
 */
export default function SrdReaderLabPage({
  initialMode = 'view',
  initialDetail = 'simple',
}: {
  initialMode?: WorkspaceMode
  /** Experiência inicial de árvore e propriedades: Simples (PO, padrão) ou Avançado (técnico). */
  initialDetail?: DetailLevel
} = {}) {
  const { state, open, close } = useLabSession()
  const [help, setHelp] = useState(false)
  const [about, setAbout] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [pending, setPending] = useState<Pending | null>(null)
  // Larguras das laterais: valem entre arquivos enquanto a página está aberta (só memória).
  const [panelWidths, setPanelWidths] = useState<PanelWidths>(DEFAULT_PANEL_WIDTHS)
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
          initialMode={initialMode}
          initialDetail={initialDetail}
          onHelp={() => setHelp(true)}
          onAbout={() => setAbout(true)}
          panelWidths={panelWidths}
          onPanelWidthsChange={setPanelWidths}
        />
      ) : (
        <>
          <DocumentBar
            fileName={currentFileName(state)}
            status={null}
            canClose={state.phase !== 'idle'}
            onOpen={() => request({ kind: 'choose' })}
            onClose={() => request({ kind: 'close' })}
            onHelp={() => setHelp(true)}
            onAbout={() => setAbout(true)}
          />
          <Body state={state} onChoose={() => request({ kind: 'choose' })} />
        </>
      )}

      {dragging && (
        <div className="pointer-events-none absolute inset-2 flex items-center justify-center rounded-xl border-2 border-dashed border-accent bg-accent/10 text-ink">
          Solte o arquivo .srd para abrir
        </div>
      )}

      <Dialog open={help} onOpenChange={setHelp}>
        {help && <HelpDialog onClose={() => setHelp(false)} />}
      </Dialog>
      <Dialog open={about} onOpenChange={setAbout}>
        {about && <AboutDialog onClose={() => setAbout(false)} />}
      </Dialog>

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
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 overflow-auto px-6 py-10">
      <div className="max-w-[68ch] space-y-3 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-accent">Beta · versão {BETA_VERSION}</p>
        <h2 className="text-2xl font-semibold text-ink">Veja um DataWindow sem abrir o PowerBuilder</h2>
        <p className="text-ink-muted">
          Abra um arquivo .srd exportado do PowerBuilder para ver bandas, textos, campos e formas como no Painter, consultar as
          propriedades de cada elemento, apresentar em tela cheia e gerar uma imagem ou um PDF para protótipos e conversas.
        </p>
      </div>
      <button
        type="button"
        aria-label="Selecionar arquivo .srd"
        onClick={onChoose}
        className="focus-ring flex w-full max-w-xl flex-col items-center gap-3 rounded-xl border-2 border-dashed border-line-strong bg-surface px-6 py-10 text-center transition-colors hover:border-accent hover:bg-accent/5"
      >
        <FileUp aria-hidden className="size-9 text-accent" />
        <span className="text-base font-medium text-ink">Arraste o arquivo .srd para cá</span>
        <span className="text-sm text-ink-muted">ou</span>
        <span className="inline-flex items-center gap-2 rounded-md bg-accent px-4 py-2 text-sm font-medium text-white">
          <FolderOpen aria-hidden className="size-4" />
          Selecionar arquivo .srd
        </span>
      </button>
      <section aria-label="Privacidade" className="w-full max-w-xl rounded-lg border border-line bg-surface p-4 text-sm">
        <h3 className="flex items-center gap-2 font-medium text-ink">
          <ShieldCheck aria-hidden className="size-4 text-success" />
          Processamento local
        </h3>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-muted">
          {PRIVACY_POINTS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </div>
  )
}
