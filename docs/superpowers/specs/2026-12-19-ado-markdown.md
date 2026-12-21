# Design — Conversor ADO ↔ Markdown

**Feature:** `ado-markdown`  
**Rota:** `/tools/ado-markdown`  
**Status:** Spec aprovado, aguardando implementação

---

## 1. Visão geral

Ferramenta de conversão bidirecional entre Markdown padrão e os dois formatos do Azure DevOps:

- **Work Item** — o campo "Description" e comentários do ADO armazenam e colam HTML.
- **Wiki** — o ADO Wiki usa um dialeto Markdown com extensões proprietárias.

O usuário cola ou digita o conteúdo de entrada, seleciona o modo de conversão e obtém o resultado para copiar.

---

## 2. Modos de conversão

Quatro direções disponíveis, selecionadas via dois selects encadeados:

| Direção (select 1) | Tipo ADO (select 2) | Resultado |
|--------------------|---------------------|-----------|
| Markdown → ADO | Work Item | HTML compatível com o editor de Work Items |
| Markdown → ADO | Wiki | Markdown no dialeto ADO Wiki |
| ADO → Markdown | Work Item | Markdown padrão (a partir de HTML) |
| ADO → Markdown | Wiki | Markdown padrão (a partir do dialeto ADO Wiki) |

Quando a direção muda, o tipo ADO reseta para `Work Item`. O texto digitado é preservado em qualquer troca de modo e convertido imediatamente no novo modo.

---

## 3. Arquitetura e estrutura de arquivos

```
src/features/ado-markdown/
├── index.tsx                  # página principal
├── components/
│   ├── ModeSelector.tsx       # dois selects encadeados
│   ├── InputPanel.tsx         # textarea de entrada
│   └── OutputPanel.tsx        # saída: texto bruto + toggle de preview
├── converter/
│   ├── index.ts               # função convert(input, mode): ConversionResult
│   ├── md-to-work-item.ts     # Markdown → HTML (ADO Work Item)
│   ├── work-item-to-md.ts     # HTML → Markdown
│   ├── md-to-wiki.ts          # Markdown → ADO Wiki dialect
│   └── wiki-to-md.ts          # ADO Wiki → Markdown padrão
└── types.ts                   # ConversionDirection, ConversionType, ConversionMode, ConversionResult
```

**Integração com o projeto:**
- Rota adicionada em `src/app/router.tsx` (`/tools/ado-markdown`).
- `recordToolVisit('ado-markdown')` chamado na montagem da página.
- `PageHeader` e `CopyButton` compartilhados reutilizados.

---

## 4. Motor de conversão (unified pipeline)

Cada modo é uma função pura `(input: string) => ConversionResult`. A lógica usa o ecossistema `unified`/`remark`/`rehype`. Adicionar suporte a um novo elemento ADO é adicionar um plugin ao pipeline, sem modificar os outros.

**Dependências:**
```
unified, remark, remark-parse, remark-stringify, remark-gfm,
remark-rehype, rehype-parse, rehype-stringify, rehype-remark,
react-markdown (usado pelo OutputPanel no modo preview)
```

**Pipelines por modo:**

| Modo | Pipeline |
|------|----------|
| MD → Work Item | `remark-parse` → `remark-gfm` → `remark-rehype` → `plugin-ado-spacing` → `rehype-stringify` |
| MD → Wiki | `remark-parse` → `remark-gfm` → `plugin-wiki-extensions` → `remark-stringify` |
| Work Item → MD | `rehype-parse` → `rehype-remark` → `plugin-clean-spacing` → `remark-stringify` |
| Wiki → MD | `remark-parse` → `plugin-wiki-normalize` → `remark-stringify` |

**Plugin de espaçamento ADO (`plugin-ado-spacing`):**  
Regra central de qualidade de saída. O ADO Work Item usa `<p>` com `margin-bottom` para separar parágrafos. O plugin normaliza para:
- Uma quebra de linha simples no Markdown → `<br>` no HTML.
- Parágrafo real (linha em branco no MD) → `</p><p>` no HTML, sem `<br>` duplo.
- Nenhuma linha em branco desnecessária adicionada.

**Elementos preservados na conversão:**
- Títulos (h1–h6)
- Parágrafos e quebras de linha
- Listas ordenadas e não ordenadas (incluindo aninhamento)
- Negrito e itálico
- Links com texto e href
- Tabelas (GFM)
- Blocos de código (inline e fenced, com linguagem)
- Citações (blockquote)

**Tipos em `types.ts`:**
```ts
type ConversionDirection = 'md-to-ado' | 'ado-to-md'
type ConversionType = 'work-item' | 'wiki'
type ConversionMode = { direction: ConversionDirection; type: ConversionType }
type ConversionResult = { ok: true; value: string } | { ok: false; error: string }
```

---

## 5. Interface

### Layout responsivo
- **`lg+`**: dois painéis lado a lado (`grid-cols-2`), altura fixa, scroll interno por painel.
- **`< lg`**: duas tabs ("Entrada" / "Saída"), largura total.

### ModeSelector
Dois `<select>` em linha no topo da página, antes dos painéis. Labels dos painéis atualizam conforme o modo (ex: "Markdown" / "HTML — Work Item").

### InputPanel
- `<textarea>` livre, sem limite de caracteres.
- Placeholder contextual conforme o modo ativo.
- Botão "Limpar" no cabeçalho do painel.

### OutputPanel
- Exibe texto bruto por padrão (somente leitura).
- Toggle "Preview" no cabeçalho: alterna para render HTML (`dangerouslySetInnerHTML` para Work Item, `react-markdown` para Markdown/Wiki).
- `CopyButton` reutilizado.
- Estado vazio: mensagem neutra "O resultado aparece aqui".
- Feedback de conversão: texto "Convertido ✓" exibido inline no cabeçalho por 1,5s após cada conversão bem-sucedida. Local ao painel, sem toast global.

---

## 6. Tratamento de erros

A função `convert()` nunca lança exceções — captura erros internos e retorna `{ ok: false, error: string }`. O `OutputPanel` exibe a mensagem de erro inline.

**Edge cases tratados:**
- String vazia ou só-espaço → retorna string vazia sem invocar o pipeline.
- HTML com tags não fechadas → `rehype-parse` normaliza automaticamente.
- Input malformado → `{ ok: false, error: "..." }` com mensagem legível.

---

## 7. Testes (Vitest)

Cada função do `converter/` tem testes unitários com fixtures de entrada/saída esperada.

**Casos obrigatórios por função:**
- Cada elemento suportado individualmente.
- Round-trip MD → Work Item → MD (preservação semântica).
- Inputs malformados (retornam `ok: false`, não throw).
- String vazia e só-espaço (retornam string vazia).

Sem testes de componente na fase inicial — a lógica crítica está isolada no `converter/`, que é puro e diretamente testável.

---

## 8. Limitações conhecidas

| Elemento | Limitação |
|----------|-----------|
| Markdown aninhado em célula de tabela | Negrito + link dentro de célula pode perder formatação em HTML→MD |
| Extensões proprietárias ADO Wiki | `::: mermaid`, alertas `> [!NOTE]`, `[[_TOC_]]` não têm equivalente em MD padrão — preservados como bloco de código com comentário de aviso |
| Emojis ADO (`:smile:`) | Não convertidos — mantidos como texto literal |
| HTML arbitrário no Work Item | Tags não-semânticas (ex: `<span style="...">`) são descartadas na conversão para MD |

Novas limitações identificadas durante a implementação devem ser adicionadas a esta seção.
