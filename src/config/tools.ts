import type { LucideIcon } from 'lucide-react'
import {
  FileText,
  Braces,
  StickyNote,
  CheckSquare,
  FileCode,
  Table2,
  GitCompare,
  Database,
  Regex,
  Calendar,
  Shuffle,
  AlignLeft,
  Calculator,
  History,
  TestTube,
  ClipboardCheck,
  CheckCircle,
  FolderOpen,
  PanelsTopLeft,
} from 'lucide-react'

export type ToolStatus = 'available' | 'in-development'
export type ToolCategory = 'documentation' | 'development' | 'productivity' | 'quality'

export interface Tool {
  id: string
  name: string
  description: string
  category: ToolCategory
  icon: LucideIcon
  path: string
  status: ToolStatus
  keywords: string[]
}

export const TOOLS: Tool[] = [
  {
    id: 'datawindow-beta',
    name: 'DataWindow Editor (Beta)',
    description: 'Abra um .srd do PowerBuilder e veja o DataWindow: bandas, textos, campos, cores e fontes, com apresentação, imagem PNG e impressão. Processamento local.',
    category: 'development',
    icon: PanelsTopLeft,
    path: '/tools/datawindow-beta',
    status: 'available',
    keywords: ['datawindow', 'powerbuilder', 'srd', 'painter', 'visualizar', 'protótipo', 'po'],
  },
  {
    id: 'ado-markdown',
    name: 'Conversor ADO ↔ Markdown',
    description: 'Converte entre Markdown padrão e formatos do Azure DevOps',
    category: 'documentation',
    icon: FileText,
    path: '/tools/ado-markdown',
    status: 'available',
    keywords: ['markdown', 'ado', 'azure', 'devops', 'wiki', 'converter'],
  },
  {
    id: 'json-formatter',
    name: 'Formatador JSON',
    description: 'Formata, valida e minifica JSON no navegador',
    category: 'development',
    icon: Braces,
    path: '/tools/json-formatter',
    status: 'in-development',
    keywords: ['json', 'format', 'validate', 'minify', 'pretty'],
  },
  {
    id: 'notes',
    name: 'Anotações',
    description: 'Notas locais com busca e ordenação',
    category: 'productivity',
    icon: StickyNote,
    path: '/tools/notes',
    status: 'in-development',
    keywords: ['notes', 'anotações', 'texto', 'local'],
  },
  {
    id: 'checklists',
    name: 'Checklists',
    description: 'Listas de verificação com progresso',
    category: 'productivity',
    icon: CheckSquare,
    path: '/tools/checklists',
    status: 'in-development',
    keywords: ['checklist', 'lista', 'tarefa', 'progresso'],
  },
  {
    id: 'markdown-editor',
    name: 'Editor Markdown',
    description: 'Editor com preview em tempo real',
    category: 'documentation',
    icon: FileCode,
    path: '/tools/markdown-editor',
    status: 'in-development',
    keywords: ['markdown', 'editor', 'preview'],
  },
  {
    id: 'markdown-table',
    name: 'Formatador de Tabelas',
    description: 'Formata tabelas Markdown',
    category: 'documentation',
    icon: Table2,
    path: '/tools/markdown-table',
    status: 'in-development',
    keywords: ['markdown', 'table', 'tabela'],
  },
  {
    id: 'diff',
    name: 'Comparador de Textos',
    description: 'Diff visual entre dois textos',
    category: 'documentation',
    icon: GitCompare,
    path: '/tools/diff',
    status: 'in-development',
    keywords: ['diff', 'compare', 'texto'],
  },
  {
    id: 'sql-tools',
    name: 'Formatador SQL',
    description: 'Formata e embeleza SQL',
    category: 'development',
    icon: Database,
    path: '/tools/sql-tools',
    status: 'in-development',
    keywords: ['sql', 'format', 'query'],
  },
  {
    id: 'validators',
    name: 'Validador de Expressões',
    description: 'Testa regex e expressões',
    category: 'development',
    icon: Regex,
    path: '/tools/validators',
    status: 'in-development',
    keywords: ['regex', 'validator', 'expressão'],
  },
  {
    id: 'date-converter',
    name: 'Conversor de Datas',
    description: 'Converte entre formatos de data',
    category: 'development',
    icon: Calendar,
    path: '/tools/date-converter',
    status: 'in-development',
    keywords: ['date', 'data', 'timestamp', 'converter'],
  },
  {
    id: 'fake-data',
    name: 'Gerador de Dados Fictícios',
    description: 'Gera dados de teste realistas',
    category: 'development',
    icon: Shuffle,
    path: '/tools/fake-data',
    status: 'in-development',
    keywords: ['faker', 'mock', 'dados', 'teste'],
  },
  {
    id: 'text-tools',
    name: 'Ferramentas de Texto',
    description: 'Transformações e manipulações de texto',
    category: 'productivity',
    icon: AlignLeft,
    path: '/tools/text-tools',
    status: 'in-development',
    keywords: ['text', 'texto', 'case', 'transform'],
  },
  {
    id: 'estimations',
    name: 'Calculadora de Estimativas',
    description: 'Calcula estimativas de desenvolvimento',
    category: 'productivity',
    icon: Calculator,
    path: '/tools/estimations',
    status: 'in-development',
    keywords: ['estimation', 'estimativa', 'planning', 'story points'],
  },
  {
    id: 'activity-history',
    name: 'Histórico de Atividades',
    description: 'Registro local de atividades',
    category: 'productivity',
    icon: History,
    path: '/tools/activity-history',
    status: 'in-development',
    keywords: ['history', 'histórico', 'atividade'],
  },
  {
    id: 'test-scenarios',
    name: 'Gerador de Cenários',
    description: 'Gera cenários de teste estruturados',
    category: 'quality',
    icon: TestTube,
    path: '/tools/test-scenarios',
    status: 'in-development',
    keywords: ['test', 'scenario', 'cenário', 'qa'],
  },
  {
    id: 'code-review-checklist',
    name: 'Checklist de Code Review',
    description: 'Lista de verificação para revisões',
    category: 'quality',
    icon: ClipboardCheck,
    path: '/tools/code-review-checklist',
    status: 'in-development',
    keywords: ['code review', 'checklist', 'revisão'],
  },
  {
    id: 'field-validator',
    name: 'Validador de Campos',
    description: 'Valida campos obrigatórios e formatos',
    category: 'quality',
    icon: CheckCircle,
    path: '/tools/field-validator',
    status: 'in-development',
    keywords: ['validation', 'campos', 'required', 'obrigatório'],
  },
  {
    id: 'test-cases',
    name: 'Organizador de Casos de Teste',
    description: 'Organiza e exporta casos de teste',
    category: 'quality',
    icon: FolderOpen,
    path: '/tools/test-cases',
    status: 'in-development',
    keywords: ['test cases', 'casos', 'qa', 'organizar'],
  },
]

export const CATEGORIES: ToolCategory[] = ['documentation', 'development', 'productivity', 'quality']

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  documentation: 'Documentação',
  development: 'Desenvolvimento',
  productivity: 'Produtividade',
  quality: 'Qualidade',
}

export const AVAILABLE_TOOLS = TOOLS.filter(t => t.status === 'available')
export const PLANNED_TOOLS = TOOLS.filter(t => t.status === 'in-development')

/** Groups tools by category in display order, leaving out empty categories. */
export function groupByCategory(tools: Tool[]): { category: ToolCategory; tools: Tool[] }[] {
  return CATEGORIES.map(category => ({
    category,
    tools: tools.filter(t => t.category === category),
  })).filter(group => group.tools.length > 0)
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
}

/** Matches name, description and keywords, ignoring case and accents. */
export function searchTools(query: string): Tool[] {
  const q = normalize(query.trim())
  if (!q) return []
  return TOOLS.filter(t => [t.name, t.description, ...t.keywords].some(text => normalize(text).includes(q)))
}
