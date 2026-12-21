import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  contentHeight,
  findSelected,
  objectsIn,
  type Align,
  type BandKind,
  type Border,
  type DemoDocument,
  type DemoFont,
  type DemoObject,
  type ObjectKind,
} from '../model'
import { OBJECT_KINDS } from '../object-kinds'

const ALIGN_LABELS: Record<Align, string> = { left: 'Esquerda', center: 'Centro', right: 'Direita' }
const BAND_KINDS: Record<BandKind, string> = {
  header: 'Cabeçalho da página',
  'group-header': 'Cabeçalho de grupo',
  detail: 'Detalhe, uma vez por linha',
  'group-trailer': 'Rodapé de grupo',
  summary: 'Resumo, no fim do documento',
  footer: 'Rodapé da página',
}

const BORDER_LABELS: Record<Border, string> = {
  none: 'Nenhuma',
  line: 'Linha',
  lowered: '3D baixo',
  raised: '3D alto',
}

interface PropertiesPanelProps {
  doc: DemoDocument
  selectedId: string | null
}

export function PropertiesPanel({ doc, selectedId }: PropertiesPanelProps) {
  const selected = findSelected(doc, selectedId)

  if (!selected) {
    return (
      <>
        <Title kind="Documento" name={doc.name} mono />
        <Section title="Geral">
          <Field label="Cenário">{doc.title}</Field>
          <Field label="Estilo">{doc.style}</Field>
          <Field label="Bandas">{doc.bands.length}</Field>
          {doc.groups && <Field label="Grupos">{doc.groups.length}</Field>}
          <Field label="Medidas">Pixels ilustrativos</Field>
          <Field label="Largura">{doc.width}</Field>
          <Field label="Altura">{contentHeight(doc.bands)}</Field>
        </Section>
        <Section title="Objetos">
          {(Object.keys(OBJECT_KINDS) as ObjectKind[])
            .map(kind => [kind, doc.objects.filter(o => o.kind === kind).length] as const)
            .filter(([, count]) => count > 0)
            .map(([kind, count]) => (
              <Field key={kind} label={OBJECT_KINDS[kind].label}>
                {count}
              </Field>
            ))}
        </Section>
        <Note>Selecione um objeto ou uma banda para ver suas propriedades.</Note>
      </>
    )
  }

  if (selected.type === 'band') {
    const { band } = selected
    return (
      <>
        <Title kind="Banda" name={band.name} />
        <Section title="Geral">
          <Field label="Nome">{band.name}</Field>
          <Field label="Tipo">{BAND_KINDS[band.kind]}</Field>
          {band.groupBy && <Field label="Agrupar por" mono>{band.groupBy}</Field>}
          <Field label="Altura">{band.height}</Field>
          <Field label="Cor de fundo"><Color value={band.fill} /></Field>
          <Field label="Objetos">{objectsIn(doc, band.id).length}</Field>
        </Section>
      </>
    )
  }

  if (selected.type === 'layer') {
    const { layer } = selected
    return (
      <>
        <Title kind="Camada" name={layer.name} />
        <Section title="Geral">
          <Field label="Nome">{layer.name}</Field>
          <Field label="Objetos">{objectsIn(doc, layer.id).length}</Field>
        </Section>
        <Note>
          {layer.id === 'background' ? 'Fica atrás das bandas.' : 'Fica à frente das bandas.'} Não tem altura própria.
        </Note>
      </>
    )
  }

  const { object } = selected
  const band = doc.bands.find(b => b.id === object.section)
  const layer = doc.layers.find(l => l.id === object.section)
  return (
    <>
      <Title kind={OBJECT_KINDS[object.kind].label} name={object.name} mono />
      <Section title="Geral">
        <Field label="Nome" mono>{object.name}</Field>
        {band && <Field label="Banda">{band.name}</Field>}
        {layer && <Field label="Camada">{layer.name}</Field>}
        {(object.kind === 'text' || object.kind === 'groupbox' || object.kind === 'button') && (
          <Field label="Texto">{object.text}</Field>
        )}
      </Section>
      {object.kind === 'compute' && (
        <Section title="Expressão">
          <code className="mx-4 my-1 block break-words rounded border bg-raised px-2 py-1.5 font-mono text-xs leading-5 text-ink">
            {object.expression}
          </code>
          <p className="px-4 py-1 text-xs text-ink-faint">Apenas ilustrativa, não é calculada.</p>
        </Section>
      )}
      <Section title="Posição">
        <dl className="grid grid-cols-2 gap-x-6 px-4">
          <Measure label="X" value={object.x} />
          <Measure label="Y" value={object.y} />
          <Measure label="Largura" value={object.width} />
          <Measure label="Altura" value={object.height} />
        </dl>
      </Section>
      <Appearance object={object} />
    </>
  )
}

function Appearance({ object }: { object: DemoObject }) {
  switch (object.kind) {
    case 'line':
      return (
        <Section title="Cores">
          <Field label="Linha"><Color value={object.color} /></Field>
        </Section>
      )
    case 'rectangle':
      return (
        <Section title="Cores">
          <Field label="Contorno"><Color value={object.color} /></Field>
          <Field label="Fundo"><Color value={object.fill} /></Field>
        </Section>
      )
    case 'button':
      return (
        <>
          <Section title="Comportamento">
            <Field label="Padrão">{object.isDefault ? 'Sim' : 'Não'}</Field>
            <Field label="Ação">Nenhuma no protótipo</Field>
          </Section>
          <Section title="Texto">
            <FontFields font={object.font} />
          </Section>
        </>
      )
    case 'picture':
      return (
        <Section title="Imagem">
          <Field label="Arquivo" mono>{object.fileName}</Field>
          <Field label="Borda">{BORDER_LABELS[object.border]}</Field>
          <p className="px-4 py-1 text-xs text-ink-faint">Nome ilustrativo. Nenhuma imagem é carregada.</p>
        </Section>
      )
    case 'groupbox':
      return (
        <Section title="Texto">
          <FontFields font={object.font} />
          <Field label="Cor"><Color value={object.color} /></Field>
        </Section>
      )
    default:
      return (
        <>
          {object.kind !== 'text' && (
            <Section title="Dados">
              <Field label="Formato" mono>{object.format}</Field>
              {object.kind === 'column' && <Field label="Estilo de edição">{object.editStyle}</Field>}
              {object.kind === 'column' && object.options && (
                <Field label="Opções">{object.options.join(' · ')}</Field>
              )}
              {object.kind === 'column' && object.checkboxText && (
                <Field label="Texto">{object.checkboxText}</Field>
              )}
              {object.kind === 'column' && object.editStyle === 'DropDownDataWindow' && (
                <Field label="Lista">Não simulada no protótipo</Field>
              )}
            </Section>
          )}
          <Section title="Texto">
            <FontFields font={object.font} />
            <Field label="Alinhamento">{ALIGN_LABELS[object.align]}</Field>
          </Section>
          <Section title="Cores e borda">
            <Field label="Texto"><Color value={object.color} /></Field>
            <Field label="Fundo"><Color value={object.fill} /></Field>
            <Field label="Borda">{BORDER_LABELS[object.border]}</Field>
          </Section>
        </>
      )
  }
}

function FontFields({ font }: { font: DemoFont }) {
  return (
    <>
      <Field label="Fonte">{font.family}</Field>
      <Field label="Tamanho">{font.size}</Field>
      <Field label="Peso">{font.bold ? 'Negrito' : 'Normal'}</Field>
      {font.italic && <Field label="Estilo">Itálico</Field>}
    </>
  )
}

function Title({ kind, name, mono = false }: { kind: string; name: string; mono?: boolean }) {
  return (
    <div className="border-b px-4 py-2.5">
      <p className="text-xs text-ink-faint">{kind}</p>
      <h3 className={cn('truncate font-medium text-ink', mono && 'font-mono text-[13px]')}>{name}</h3>
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details open className="group border-b open:pb-2">
      <summary className="focus-ring-inset flex h-8 cursor-pointer list-none items-center gap-1 px-2 text-xs font-medium text-ink-muted hover:text-ink coarse:h-11 [&::-webkit-details-marker]:hidden">
        <ChevronRight size={14} aria-hidden className="text-ink-faint transition-transform group-open:rotate-90" />
        {title}
      </summary>
      {children}
    </details>
  )
}

function Field({ label, mono = false, children }: { label: string; mono?: boolean; children: React.ReactNode }) {
  return (
    <dl className="flex min-h-7 items-baseline gap-3 px-4 py-1">
      <dt className="w-24 shrink-0 text-xs text-ink-faint">{label}</dt>
      <dd className={cn('min-w-0 break-words tabular-nums text-ink', mono ? 'font-mono text-xs' : 'text-[13px]')}>
        {children}
      </dd>
    </dl>
  )
}

function Measure({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex min-h-7 items-baseline justify-between gap-2 py-1">
      <dt className="text-xs text-ink-faint">{label}</dt>
      <dd className="text-[13px] tabular-nums text-ink">{value}</dd>
    </div>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="px-4 py-3 text-xs text-ink-faint">{children}</p>
}

function Color({ value }: { value: string | null }) {
  if (value === null) return 'Transparente'
  return (
    <span className="inline-flex items-baseline gap-2 font-mono text-xs">
      <span aria-hidden className="size-3.5 self-center rounded-sm border border-line-strong" style={{ background: value }} />
      {value}
    </span>
  )
}
