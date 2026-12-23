import changelog from '../../../../docs/datawindow-editor/CHANGELOG.md?raw'
import { BUILD_INFO } from '../build-info'

/**
 * Versão do Beta: fonte única para a interface. O changelog público
 * (`docs/datawindow-editor/CHANGELOG.md`) precisa começar por esta versão; um teste confere, e as
 * notas mostradas em "Sobre esta versão" são lidas dele no build.
 */
export const BETA_VERSION = '0.1.0-beta.2'

/** Texto curto da identificação: "Beta 0.1.0-beta.2 · build 1a2b3c4" (commit do build, quando houver). */
export function versionLabel(): string {
  return `Beta ${BETA_VERSION}${BUILD_INFO.commit ? ` · build ${BUILD_INFO.commit}` : ''}`
}

export interface ReleaseNotes {
  readonly version: string
  readonly date: string | null
  readonly sections: readonly HelpSection[]
}

/** Seção `## <versão> — <data>` do changelog, com os itens de cada `###`, sem marcação Markdown. */
export function releaseNotes(markdown: string, version: string): ReleaseNotes | null {
  const lines = markdown.split(/\r?\n/)
  // Versão inteira: `0.1.0-beta.2` não casa `0.1.0-beta.20`.
  const start = lines.findIndex((line) => line === `## ${version}` || line.startsWith(`## ${version} `))
  if (start < 0) return null
  const date = /—\s*(\S+)\s*$/.exec(lines[start])?.[1] ?? null
  const sections: { title: string; items: string[] }[] = []
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break
    if (line.startsWith('### ')) sections.push({ title: line.slice(4).trim(), items: [] })
    else if (line.startsWith('- ') && sections.length > 0) sections[sections.length - 1].items.push(plain(line.slice(2)))
  }
  return { version, date, sections: sections.filter((section) => section.items.length > 0) }
}

function plain(text: string): string {
  return text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').trim()
}

/** Notas desta versão, lidas do changelog no build. */
export const RELEASE_NOTES = releaseNotes(changelog, BETA_VERSION)

/** Versão mais recente registrada no changelog (para o teste de sincronização). */
export function latestChangelogVersion(markdown: string = changelog): string | null {
  return /^## (\S+)/m.exec(markdown)?.[1] ?? null
}

export interface HelpSection {
  readonly title: string
  readonly items: readonly string[]
}

/** Guia rápido para POs, o mesmo de `docs/datawindow-editor/GUIA-RAPIDO-PO.md`, em linguagem simples. */
export const QUICK_GUIDE: readonly HelpSection[] = [
  {
    title: 'O que é',
    items: [
      'Uma ferramenta que abre um DataWindow exportado do PowerBuilder (arquivo .srd) e mostra como ele é visualmente: bandas, textos, campos, linhas e formas.',
      'Serve como referência para protótipos, conversas sobre funcionalidades e alinhamento com o desenvolvimento. Não substitui o PowerBuilder.',
    ],
  },
  {
    title: 'Abrir um arquivo',
    items: [
      'Clique em "Selecionar arquivo .srd" ou arraste o arquivo para a página.',
      'O arquivo é lido só neste navegador: nada é enviado pela importação nem guardado depois que a aba é fechada.',
    ],
  },
  {
    title: 'Navegar e dar zoom',
    items: [
      'Use os botões de zoom ou "Ajustar" para caber na largura. A faixa à esquerda mostra as bandas; clique numa banda para selecioná-la.',
      'O botão "Estrutura" abre a lista "Bandas e controles": cada banda com os elementos visuais dela. "Mostrar itens técnicos" inclui fonte de dados, metadados e instruções sem desenho.',
      'Dentro de uma caixa de grupo (GroupBox), clique direto no campo ou texto para selecioná-lo; a caixa é selecionada pela borda, pelo título ou pela lista.',
      'PageDown e PageUp, ou as setas, passam de um elemento para o próximo.',
    ],
  },
  {
    title: 'Consultar propriedades',
    items: [
      'Clique num elemento do desenho. O painel "Propriedades" mostra tipo, texto, campo, posição, tamanho, fonte, cores e visibilidade.',
      'Sem nada selecionado, o painel mostra o resumo do documento e o que foi ou não representado.',
      'Detalhes técnicos (origem no SRD e diagnósticos) ficam nas abas marcadas como avançadas.',
    ],
  },
  {
    title: 'Apresentar',
    items: ['O botão "Apresentar" mostra só o DataWindow, na janela inteira, com zoom e navegação por bandas. Esc sai.'],
  },
  {
    title: 'Imagem e impressão',
    items: [
      '"Imagem PNG" baixa uma imagem do DataWindow inteiro, sem as ferramentas do editor.',
      '"Imprimir" abre a impressão do navegador; escolha "Salvar como PDF" para gerar um PDF neste computador.',
    ],
  },
  {
    title: 'Limitações conhecidas',
    items: [
      'A aparência é aproximada: medidas, cores do sistema e fontes seguem perfis de referência ainda não validados no PowerBuilder.',
      'Colunas mostram o nome do campo, como no Painter; não há dados. Campos calculados mostram a expressão, que não é calculada.',
      'Cores, visibilidade e fontes definidas por condições aparecem com o valor padrão declarado e são marcadas como dinâmicas.',
      'Imagens nunca são carregadas. Relatórios aninhados, gráficos e objetos OLE aparecem como caixas de aviso.',
      'Se a fonte original não estiver instalada, o navegador usa uma parecida, e o painel avisa.',
    ],
  },
  {
    title: 'Edição (experimental)',
    items: [
      'O modo "Editar (experimental)" permite mover, criar, excluir e alterar propriedades e exportar um novo .srd. Ainda não tem validação no PowerBuilder: use só para testes.',
      'No painel de propriedades, "Simples" mostra texto, fonte, cores, alinhamento, borda, visibilidade e tamanho com nomes comuns; "Avançado" mostra todas as propriedades do SRD. Os dois alteram o mesmo documento, e Ctrl+Z desfaz em qualquer um.',
    ],
  },
  {
    title: 'Reportar um problema',
    items: [
      'Descreva o que esperava ver e o que apareceu, com o tipo de elemento e a propriedade envolvida.',
      'Nunca anexe arquivos .srd, capturas de tela ou textos com dados da empresa: use apenas exemplos fictícios.',
    ],
  },
]

export const PRIVACY_POINTS: readonly string[] = [
  'O aplicativo e o seu código são publicados na internet (GitHub Pages); a página não é privada nem exige login.',
  'O arquivo escolhido é lido e processado só neste navegador: a importação não envia o conteúdo, e nada é guardado depois que a aba é fechada.',
  'Extensões instaladas no navegador podem ter as próprias regras de acesso ao conteúdo da página.',
  'Abrir arquivos da empresa aqui depende da política da empresa.',
]
