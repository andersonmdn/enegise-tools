# DataWindow Editor — Projeto Beta: visualização para POs (2026-12-23)

> Detalhamento do Projeto Beta do Laboratório de SRD (`src/features/datawindow-srd-reader-lab/`), branch `feat/srd-reader-lab`. Exceção registrada **antes** da implementação no plano de acompanhamento do DataWindow Editor (seção 8.3, linha de 2026-12-23 "Projeto Beta").
>
> **Nada aqui conclui V-01, G-01, V-03, V-04, V-05, F1-06 ou F2-02, nem resolve DP-09.** Gramática e parser não foram alterados. A conversão de unidades (`rendering/units.ts`) não foi alterada. As regras de cor e fonte são **evidência sintética** para a futura V-04, não validação.

## Objetivo

Fluxo principal: **importar SRD → interpretar → visualizar → inspecionar → apresentar → gerar referência visual**, sem conhecimento de SRD. A edição e a exportação de SRD continuam disponíveis, identificadas como experimentais.

## Produto

| Item | Implementação |
|---|---|
| Rota principal | Ferramenta `datawindow-beta` em `TOOLS` (`#/tools/datawindow-beta`): menu, página inicial e busca. `#/prototypes/srd-reader-lab` continua e redireciona. A página inicial do hub não muda (decisão conservadora: o hub tem outras ferramentas). |
| Importação | Tela com nome, Beta e versão, explicação, área de arrastar e soltar, botão e o quadro "Processamento local". Falhas com orientação; detalhes técnicos recolhidos. Limite de 10 MB mantido. |
| Visualizar (padrão) | Somente leitura: sem mover, redimensionar, criar, excluir, desfazer ou exportar SRD. Estrutura recolhida, detalhes com **Propriedades** (consulta simplificada) e **Documento** (resumo, fontes, cobertura, arquivo); Origem no SRD e Diagnósticos marcados como avançados. Navegação por banda ("ir para"), PageUp/PageDown e setas. Aviso de representação parcial quando há. |
| Editar (experimental) | Tudo o que já existia (etapas 3 a 7), sem mudança de comportamento. |
| Apresentação | Janela inteira, só a folha: zoom, ajuste à largura ou ao documento inteiro, ir para banda, tela cheia; controles invisíveis (`visible` 0) ocultos; Esc sai. |
| Imagem PNG | Documento inteiro (não só o visível), desenhado fora da tela a 100%, 200% ou no zoom atual; SVG `foreignObject` → canvas → PNG, na aba. Escala reduzida automaticamente acima dos limites do canvas. Nome: nome-base do arquivo + `_visualizacao.png`. |
| Impressão | Folha de impressão num portal fora da aplicação, A4 paisagem, reduzida para caber na largura; "Salvar como PDF" do navegador. |
| Ajuda | Guia rápido, limitações, edição experimental, como reportar problemas (sem anexar dados) e privacidade. |
| Versão | `0.1.0-beta.1` (`components/beta.ts`); changelog em `docs/datawindow-editor/CHANGELOG.md`. |

## Cores (`rendering/colors.ts`)

Camada única; os componentes não convertem cores. Cada resultado traz valor original, representação, número, CSS, grau de confiança, rótulo, se é dinâmico e o motivo.

**Fatos documentados (Appeon PowerBuilder 2022 R3):**

- Users Guide, "Specifying colors" e PowerScript Reference, "RGB": número = `red + 256*green + 65536*blue` (vermelho no byte baixo; não é a ordem `#rrggbb`).
- Users Guide, "Background.Color": com `Background.Mode` transparente, `Background.Color` é ignorado.
- DataWindow Reference, "Color": fundo no DataWindow; cor do texto em Column, Compute e Text; só Column aceita expressão.
- Users Guide, "Choosing colors": cores do sistema são as do Windows do usuário e mudam em execução. **Os números não são publicados.**
- DataWindow Reference, "Brushmode": 0 sólido a 6 imagem (gradientes não desenhados no Beta).

**Evidência da comunidade (não oficial), no perfil de referência:** byte alto como marcador — 0x02 texto da janela, 0x04 face de botão, 0x08 barra de rolagem, 0x10 área de trabalho, 0x20 transparente, 0x40 fundo da janela. Cores desenhadas com o padrão do Windows 10/11, tema claro (`#000000`, `#f0f0f0`, `#c8c8c8`, `#ababab`, `#ffffff`).

**Hipóteses (marcadas na interface):** `background.mode=2` opaco (constante OPAQUE do Windows GDI); bytes baixos de uma cor do sistema ignorados.

**Expressões:** nunca avaliadas; o valor antes de `~t` é desenhado e a propriedade é marcada como dinâmica. Sem padrão numérico: cor de reserva identificada.

**Reservas do desenho (identificadas):** texto sem `color` em preto; folha sem `color` em branco; banda transparente ou sem cor não pinta; fundo de controle sem modo pinta só cor traduzível.

## Tipografia e caixa (`rendering/typography.ts`)

- Tamanho: a conversão única de `font.height` em `rendering/units.ts` (negativo = pontos; positivo = unidade do DataWindow). Nada duplicado.
- Família: nome original primeiro, depois substitutos locais (ex.: MS Sans Serif → Microsoft Sans Serif, Tahoma, Arial) e a genérica de `font.family`/`font.pitch`. Nenhum download. Fonte não instalada detectada por medição local em `OffscreenCanvas` (`document.fonts.check` devolve `true` também para fontes inexistentes no Chromium) e avisada no painel e no resumo.
- Documentados e aplicados: `alignment` 0 a 3; `font.weight`; itálico, sublinhado, tachado; `font.escapement` (décimos de grau, ponto de rotação pelo alinhamento); `border` 0 a 6 (desenhada por dentro, sem mudar a geometria).
- Texto recortado na caixa (sem reticências), quebras do SRD mantidas, quebra por palavra quando a altura comporta. Centralização vertical mantida como antes (não documentada; pendente de calibração).

## Bandas, controles e ordem de desenho

- Cor da folha (`datawindow(color)`), das bandas (`color`; nas de grupo, `header.color`/`trailer.color` do `group`).
- **Linhas desenhadas na ordem do arquivo** (antes ficavam num SVG por baixo de todos os controles; uma linha declarada depois de um retângulo preenchido ficava escondida).
- Botão com face e relevo do Windows quando o SRD não traz fundo; GroupBox com moldura e título sobre a cor da banda.
- Report, Graph, OLE e tipos desconhecidos: caixa de aviso "não representado".

## Cobertura visual (`model/coverage.ts`)

Classificação declarada, sem percentuais; separada da edição. **Nenhum tipo com suporte completo** enquanto V-03 e V-04 estão pendentes.

| Tipo | Visualização | Edição |
|---|---|---|
| Text, Line, Rectangle, RoundRectangle, Ellipse, Button, GroupBox | Representado com limitações | Experimental |
| Column (nome do campo, sem dados; estilos de edição como caixa simples), Compute (expressão, sem cálculo), Bitmap (nunca carregada) | Representação parcial | Experimental |
| Report, Graph, OLE e desconhecidos | Não representado (caixa de aviso) | Somente leitura |
| `sparse`, `htmltable` e outras instruções sem efeito visual | Não interpretado | — |

O resumo do documento mostra contagens por tipo, os sem posição e as estruturas não interpretadas.

## Segurança e privacidade

- Processamento local; nenhum upload, backend, telemetria, persistência, cookie ou log de conteúdo. Teste de isolamento atualizado: registro em `TOOLS` e página em `tool-pages.ts` permitidos; `react-dom` só para o portal de impressão; só `rendering/snapshot.ts` cria imagem, e só de `data:image/svg+xml` montado na aba; estilos com `url(` descartados; `edit/download.ts` continua o único módulo que cria link `blob:`.
- Verificação no Edge (headless, DevTools Protocol, arquivo sintético): **nenhuma requisição de rede** depois da importação, durante a apresentação e a geração do PNG.
- Textos da interface dizem que o aplicativo é publicado na internet, que o arquivo é processado localmente, que extensões têm regras próprias e que o uso corporativo depende da política da empresa. Nunca dizem que o GitHub Pages é privado.

## Pacote de calibração (V-04)

`public/validation/datawindow/val08_01_cores_fontes.srd` (cenário 08 do kit `#/prototypes/srd-validation-kit`), sintético, UTF-16 LE com BOM e CRLF, conferido byte a byte com `tests/features/srd-validation-kit/sources.ts`: cores RGB conhecidas e intermediárias, as cinco cores do sistema e uma com bytes baixos, transparência, modos de fundo 0/1/2, **uma** cor por expressão constante (exceção registrada no arquivo de fontes), fontes, alinhamentos, bordas e cores de banda. Procedimento: abrir no PowerBuilder 2022 R3 e no Beta, lado a lado, e anotar por amostra a cor do Painter e da Preview. Só então a V-04 pode ser respondida.

## Evidências

- Testes automatizados (camadas de cor, tipografia, cobertura, imagem; interface do Beta; kit com o pacote de calibração; testes de edição existentes no modo Editar).
- Navegador real (Edge headless, 1600×1000, arquivo sintético): cores calculadas conferidas, inspeção, apresentação, PNG baixado e redirecionamento da rota antiga. **Não substitui** a comparação com o PowerBuilder.

## Revisões (et-review, ciclo 1)

Revisão 1 (técnica) e Revisão 2 (qualidade, segurança e privacidade) rodaram em paralelo sobre o mesmo diff. Nenhum achado de privacidade, rede ou execução de conteúdo. Corrigido:

- **Bloqueante:** linhas desenhadas até 2,5 px fora do lugar (o desenho se ancorava na área de clique ampliada, não na caixa). O teste voltou a conferir a posição absoluta na folha (96 PBU = 24 px). Conferido também no Edge (tela e PNG).
- Modo Visualizar: a aba Campos (inserir no layout) some, e a ferramenta de criação é descartada ao trocar de modo nos dois sentidos; navegação por setas ignora Alt/Ctrl (Alt+← continua sendo "voltar" do navegador).
- Testes de somente leitura: Delete, Backspace, Ctrl+Z/Y/D e Shift+setas no desenho e na estrutura; ajuste "Inteiro"; foco preso na apresentação e devolvido ao botão; falha da imagem; folha de impressão retirada sem `afterprint` e ao fechar.
- Apresentação com foco preso (diálogo modal) e `<select>` de banda controlado; estágio do PNG e folha de impressão com `inert`.
- Imagem: escala bloqueada durante a geração; falha ao baixar vira mensagem; filtro de estilos descarta também `image-set(` e `src(`.
- Impressão: reserva de 1 s depois que `print()` retorna, para navegador que não avisa `afterprint`.
- Cores de reserva (`REFERENCE_COLORS`) centralizadas em `colors.ts`; o componente não tem mais valores próprios.
- Nome de fonte como "constructor" não busca o protótipo do objeto de substitutos; quebras de linha retiradas do nome.
- Testes de isolamento: a regra de `console` voltou a ser estrita (só o nome de fonte "Lucida Console" é desconsiderado); a do protótipo afirma que `datawindow-beta` é a única ferramenta DataWindow em `TOOLS`.
- Textos de interface: "laboratório" → "ferramenta".

Fora desta entrega (registrado): `downloadBlob` revoga a URL com `setTimeout(…, 0)` (pré-existente); `LoadFailure` mostra a mensagem do parser recolhida em "detalhes técnicos" (só na tela); `.gitignore`, `CLAUDE.md` e `.claude/` são alterações locais anteriores, fora do commit desta entrega.

## Pendente

- V-04 (cores do sistema, modo 2, bytes baixos, expressão no Painter) e V-03 (relação PBU/pixel), no computador do trabalho, com o pacote 08.
- Alinhamento vertical do texto e métricas de fonte contra o GDI.
- Gradientes (`brushmode` 1 a 5), imagem de fundo e transparência percentual (`transparency`) não desenhados.
- Estilos de edição de Column (DropDownDataWindow, CheckBox, RadioButtons) desenhados como caixa simples.

## Versão 0.1.0-beta.2 — experiência PO (2026-12-23)

Origem: retorno de uma PO sobre dificuldade de navegação e de leitura das informações. Implementada e revisada na branch `feat/srd-reader-lab`; **Publicado: commit a737c44, PR #10, merge 1ecb976, deploy concluído.**

### O que foi feito

- **Bandas e controles** (antes "Estrutura"): por padrão a árvore mostra só as bandas existentes e os controles visuais de cada uma (controles desenhados e áreas de tipos sem representação, com posição). Metadados, opções do DataWindow, fonte de dados (table/SQL), colunas da tabela, grupos e instruções sem desenho ficam atrás de **Mostrar itens técnicos** (a árvore completa anterior). Nada é removido do documento nem da exportação; a seleção é preservada; há aviso quando o item selecionado é técnico.
- **Campos de dados (n)** (antes "Campos", só no modo Editar): nome, tipo em linguagem comum (ex.: "Texto (até 10 caracteres)"), "Usado N vezes no layout" / "Não usado no layout" e botão "Inserir" com rótulo; id e tipo do SRD só com itens técnicos. Decisão: a aba fica no modo Editar porque é o ponto de inserção de Column; no Visualizar o campo aparece nas propriedades da Column. Causa da confusão anterior: ícone de colunas sem texto como única identificação do botão de inserir e "Nx"/"id N" técnicos.
- **Propriedades Simples/Avançado** (modo Editar): "Simples" (padrão) é um subconjunto do catálogo experimental com nomes comuns: Conteúdo (texto exibido/título/texto do botão, formato de exibição), Aparência (fonte, tamanho em pontos, negrito, itálico, sublinhado, alinhamento, cor do texto, cor de fundo, borda, cor e espessura da linha, cor do preenchimento, mostrar elemento) e Layout (largura, altura, posição; início/fim para linhas; altura e cor para bandas), mais "Informações do campo" (somente leitura) para Column e aviso de fórmula para Compute. "Avançado" é o painel técnico anterior completo (nome técnico, valor original, origem, limitações, ausentes, referências, Mudar de banda). Ambos usam o mesmo `FieldModel` (`fieldsOf`), o mesmo commit do editor, o mesmo histórico (Desfazer/Refazer) e a mesma exportação. O Visualizar mantém o inspetor somente leitura.
- **Segurança do Simples:** só edita valores com a forma esperada; valor por condição, valor bruto e atributo protegido (name, id, band, SQL) ficam bloqueados com "Ver no modo Avançado". Alinhamento (0–3) e borda (0–6) só com os códigos que o desenho já interpreta (`rendering/typography.ts`); outro código fica somente leitura. Cor pela fórmula RGB documentada; cor do sistema e transparência aparecem pelo nome, e escolher grava cor fixa. Negrito grava 700/400. `font.height` negativo = pontos; positivo é mostrado e gravado como unidade do DataWindow.
- **GroupBox:** hit testing novo (`canvas-model.pickAt` / `onGroupBoxEdge`, usado em `DesignCanvas`). Prioridade: controle comum de cima que contém o ponto; depois borda (6 px de tela) ou faixa do título do GroupBox; senão o clique vale como clique no fundo. Seleção, Ctrl/Shift, arraste e criação de controles dentro do GroupBox funcionam; o GroupBox é selecionável por borda, título, lista e teclado. Sem solução por CSS/z-index.
- **Versão:** `BETA_VERSION = 0.1.0-beta.2` em `components/beta.ts` (fonte única); o changelog público começa por essa versão (teste confere) e as notas de "Sobre esta versão" são lidas dele no build. Identificador "Beta 0.1.0-beta.2" ao lado do nome na barra superior; ao clicar, diálogo com versão, build (commit curto do `GITHUB_SHA` no Actions ou git local), data de compilação, origem (dev local / GitHub Actions / build local; nunca afirma "publicado"), aviso de alterações locais não commitadas, notas e limitações. Build vem de `define` no `vite.config.ts`; `package.json` mantém 0.0.0 (versão do hub).
- Testes antigos do modo Editar passam `initialDetail="advanced"` (nova prop da página, como `initialMode`).

### Decisões

- **Z-order (trazer para frente / enviar para trás) NÃO implementado.** `compareTrees` (`edit/structure.ts`) recusa reordenar instruções e não há evidência de que a ordem das instruções no SRD represente a ordem visual do PowerBuilder. Decisão conservadora, a reavaliar com validação no PowerBuilder.
- Aba de campos mantida no modo Editar (ver acima).

### Evidências (somente locais)

- `pnpm test:run`: 60 arquivos, 902 testes passando; `typecheck` ok; `lint` sem avisos novos (1 aviso anterior em `ado-markdown`); `build` ok.
- Testes novos e fictícios: `tests/features/datawindow-srd-reader-lab/po-experience.test.tsx` (cenários A–E), `components/hit-test.test.ts`, `version.test.ts`; fixture `GROUPBOX_SRD` em `fixtures.ts`.
- Revisões (`et-review`), ciclo 1: `et-revisor-tecnico` aprovou sem bloqueante (achados: lacunas de teste de valores atípicos e de Ctrl/área no GroupBox, flag `passThrough` obsoleta, preto em cor do sistema, teste de versão sem git); `et-revisor-qualidade` aprovou sem bloqueante e sem achado de privacidade (achados: teste de versão sem git, hash de build sujo, regex da versão no changelog, `charAt`, comentário do `ColorEditor`). Todos corrigidos e revalidados (902 testes); a reavaliação do `et-revisor-tecnico` aprovou as correções.
- **Validação manual em navegador real** (build de produção local, Edge headless via DevTools Protocol, SRD sintético `d_grupo_ficticio` com GroupBox declarado depois dos controles): versão e "Sobre esta versão" (commit local com aviso de alterações não commitadas), árvore só com bandas e controles, clique no interior do GroupBox selecionando Column e Text (Visualizar e Editar), borda selecionando o GroupBox, interior vazio limpando a seleção, Simples por padrão, Negrito refletido no desenho e no Avançado (`font.weight=700`), Desfazer, nenhuma requisição de rede depois da importação. **Falha encontrada só no navegador real e corrigida:** a Column escolhida pelo interior do GroupBox sobe para cima dele (`z-[1]`) entre o pointerdown e o pointerup, e o navegador entrega o clique ao ancestral comum (a folha), que limpava a seleção; a folha passa a engolir esse clique (`onPaperClick`), com teste de regressão e aprovação do `et-revisor-tecnico`. O cancelamento do ponteiro também zera o estado pendente.
- Nada disso é validação no PowerBuilder.

### Limitações e pendências

- Z-order não suportado.
- O modo Simples não inclui propriedades ausentes no SRD (só no Avançado) nem "Mudar de banda".
- "Mostrar itens técnicos" vale para a árvore e para a lista de campos.
- Cores do sistema escolhidas viram RGB fixo; borda e alinhamento com códigos fora das listas só no Avançado.
- O hash de build local reflete o HEAD (com aviso quando há alterações não commitadas).
- **Publicado:** commit a737c44, PR #10, merge 1ecb976, deploy concluído. V-01, G-01, V-03, V-04, V-05, F1-06, F2-02 e DP-09 sem mudança.

## Versão 0.1.0-beta.3 — crescimento automático do Detail (2026-12-23)

Origem: problema visto numa demonstração para uma PO. Ao arrastar um controle para baixo, a banda Detail não crescia.

### Causa

`clampDelta` (`edit/layout.ts`) limitava o deslocamento vertical à altura atual da banda, no arraste e nas setas, e nada aumentava a altura da banda.

### O que foi feito

- Regra única e pura em `edit/band-fit.ts` (`fitDetailBand`, `detailHeightFor`, `detailFitMargin`), aplicada em `use-editor.apply` a toda operação (arraste, teclado, painel Y/Altura, criar, duplicar, inserir Column/Compute, Mudar de banda), na mesma entrada do histórico.
- A regra só cresce. Age apenas quando um controle do Detail, alterado ou novo, passa da altura atual. Considera todos os controles da banda com geometria literal (box e line pelos dois pontos). Não age quando a operação edita a própria instrução detail (altura manual respeitada). Outras bandas nunca mudam.
- `clampDelta` não limita mais o Detail para baixo. `relocate` para o Detail usa limite infinito (arraste de outra banda e "Mudar de banda").
- Prévia do arraste no `DesignCanvas` (`heightsFor`) usa a mesma regra. A borda do Detail, as bandas seguintes e a folha acompanham durante o gesto. Esc cancela.

### Decisões

- Margem de 4 px CSS a 100%, convertidos pela camada de unidades (`nativeStep`, mínimo 1 unidade). Não há convenção comprovada do PowerBuilder para essa folga.
- Altura do Detail por expressão ou ausente não é gravada. A barra de status avisa só se a operação passar da extensão desenhada.
- Arrastar do Detail para uma banda de baixo deixou de ser possível por arraste, porque o Detail cresce no lugar. Usar "Mudar de banda" (registrado no changelog e em `LIMITACOES-CONHECIDAS.md`).
- Rolagem automática perto da borda do viewport: não implementada (secundária).
- `BETA_VERSION = 0.1.0-beta.3`. `version.test.ts` e `po-experience.test.tsx` passaram a ler as notas de `RELEASE_NOTES` em vez de texto fixo da beta.2.

### Evidências (somente locais)

- Testes novos `tests/features/datawindow-srd-reader-lab/edit/band-fit.test.ts` e `detail-auto-grow.test.tsx`: cenários A–F, Esc, seleção múltipla, Undo/Redo, exportar e reimportar, expressão, Mudar de banda.
- `pnpm test:run`: 62 arquivos, 924 testes passando; `typecheck` ok; `lint` sem erros (1 aviso preexistente em `ado-markdown`); `build` ok.
- Revisões (`et-review`), ciclo 1:
  - `et-revisor-tecnico`: aviso indevido com altura por expressão (corrigido); arraste Detail para banda de baixo (aceito como decisão documentada, com teste); lacunas de teste (cobertas).
  - `et-revisor-qualidade`: sem achado de segurança ou privacidade; regra duplicada no componente (extraída para `detailHeightFor`); versão em documentos (atualizada).
  - Reavaliação: ambos aprovaram.
- **Validação manual em navegador real** (build de produção local, Edge headless via DevTools Protocol, SRD sintético `d_grow_ficticio`): versão "Beta 0.1.0-beta.3"; Detail 120 para 214 durante o arraste, Summary 160 para 254, folha 210 para 304; Desfazer volta a 120 e Y 70; Refazer reaplica; nenhuma requisição de rede com conteúdo após a importação (só uma fonte estática do app).
- Nada disso é validação no PowerBuilder.

### Publicação

- Publicada: commit f58be91, merge 2e93043 do PR #11.

## 0.1.0-beta.4 — menus contextuais

### Objetivo

Menu de botão direito sobre os elementos do desenho, da lista Bandas e controles e do espaço vazio das bandas, executando as operações reais já existentes, sem segunda lógica.

### Arquitetura

- Fluxo: evento contextual, seleção atual, comando existente, `editor.apply`, canvas e painéis.
- Componente genérico `src/components/ui/context-menu.tsx` sobre `@radix-ui/react-dropdown-menu` (já existente); os itens são só dados.
- Despacho em `Workspace.runMenuAction` para as funções da barra: `duplicateSelection`, `requestRemove`, align/distribute/equalize, `moveSelectionToBand`, create.
- `DesignCanvas.onPaperContextMenu` reutiliza `pickAt` para o hit testing do GroupBox; `StructureTree.onContextMenu` cobre a lista.

### Regras de seleção

- Botão direito fora da seleção: seleção única naquele elemento.
- Dentro de uma seleção múltipla: a seleção é preservada.
- Em área vazia: limpa a seleção.

### Modos

- Simples: operações do dia a dia.
- Avançado: o mesmo, mais Ver origem no SRD e diagnósticos.
- Visualizar: só Ver propriedades e Selecionar banda.

### Teclado

Tecla ContextMenu, Shift+F10, setas, Enter, Esc e retorno do foco ao fechar. Itens indisponíveis são focáveis, com `aria-disabled`.

### Decisões

- Z-order não implementado (mesma justificativa da beta.2).
- Aviso de lint `react(preserve-manual-memoization)` no `useMemo` `impact` do Workspace aceito: é só lint, o build não usa React Compiler; a regra dispara com a ref e o efeito usados para devolver o foco após o fechamento do menu.

### Evidências (somente locais por enquanto)

- `pnpm test:run`: 937 testes em 63 arquivos (antes das correções de revisão); testes do Beta/DW: 758 em 43 arquivos após as correções; validação final: `pnpm test:run` com 939 testes em 63 arquivos.
- `typecheck` ok; `lint` com 0 erros, 1 aviso anterior em `ado-markdown` mais o aviso aceito acima; `build` ok.
- Validação manual em navegador real, com build de produção local, Edge e Chrome headless (Playwright), SRD sintético: 27/27 verificações em cada (menus de elemento, seleção múltipla, GroupBox, espaço vazio, árvore, teclado, menu nativo em campo de texto, sem requisições externas, sem erros no console). Capturas só locais, fora do repositório.
- Revisões `et-revisor-tecnico` e `et-revisor-qualidade`: ciclo 1 com achados (foco devolvido após clique fora; itens desabilitados não focáveis; janela de supressão do contextmenu; corrida de foco entre menus; `openProperties` na criação), todos corrigidos. Ciclo 2: as duas revisões aprovaram. Aceito como cosmético: criar pelo menu abre o painel Detalhes mesmo quando a criação é recusada ou o diálogo do Compute é cancelado.
- Nada disso é validação no PowerBuilder.

### Pendente

- Publicada: commit 493adc9, PR #12, merge 70fc17c em `main`, deploy do GitHub Pages concluído (registro no plano de acompanhamento, 8.1).
- V-01, G-01, V-03, V-04, V-05, F1-06, F2-02 e DP-09 sem mudança.

## 0.1.0-beta.5 — Padrões de DataWindow

### Objetivo

Analisar uma DataWindow contra um perfil de padrões, apontar divergências e aplicar as configurações recomendadas de forma controlada, inclusive em Columns novas. Nada é inventado: sem informação suficiente, o editor pede o dado ao usuário.

Plano detalhado (arquitetura, decisões 1 a 13, revisões, dívidas e pendências): [`2026-12-23-datawindow-padroes.md`](2026-12-23-datawindow-padroes.md).

### O que foi feito

- Aba **Padrões** no modo Editar, com resumo da análise e lista de divergências por Column.
- **Perfil JSON local**: o usuário carrega o perfil da equipe no navegador (nada é enviado nem guardado). O repositório traz só um perfil de demonstração fictício.
- **Classificação** das Columns por estilo de edição e tipo; quando isso não basta, a classificação é pedida ao usuário.
- **Regras gerais e por categoria**, convertidas em recomendações e operações reais: Initial, Validation Expression, Validation Message, TAG, Format e Alignment, além das propriedades de edição.
- **Aplicação** individual e em lote, numa única operação do histórico (um Ctrl+Z desfaz o lote), com **prévia** antes de aplicar.
- Menu de botão direito **"Aplicar padrão à Column"** e **Nova Column com padrão**.
- Exportação e reimportação preservam as alterações (exercitadas nos testes).

### Informações que exigem entrada manual

Classificação quando estilo e tipo não bastam; NOT NULL; tamanho de numéricos; Format; máscara; valores da CheckBox e estado inicial; DataWindow, Display Column e Data Column da lista; opções por linha; regra de validação; mensagem; TAG; estilo FreeForm ou Tabular.

### Propriedades suportadas (`edit/column-spec.ts`)

- `CONTROL_SPEC_ATTRS` (no controle da Column): `tag`; `edit.limit`, `edit.case`, `edit.autoselect`, `edit.nilisnull`, `edit.required`, `edit.focusrectangle`; `editmask.mask`, `editmask.required`, `editmask.focusrectangle`; família `ddlb.*` (limit, allowedit, case, useasborder, nilisnull, required, vscrollbar); família `dddw.*` (name, displaycolumn, datacolumn, percentwidth, lines, limit, allowedit, case, useasborder, nilisnull, required, vscrollbar); `checkbox.*` (text, on, off, scale, threed, lefttext); `radiobuttons.*` (columns, scale, threed, lefttext).
- `TABLE_SPEC_ATTRS` (na definição em `table(...)`): `initial`, `validation`, `validationmsg`. Nenhum outro atributo de `table(...)` é tocado.

### Limitações

- Trocar o estilo de edição **recria** a Column.
- `values` (lista de valores) nunca é criado.
- Formas gravadas e a localização de `initial`, `validation` e `validationmsg` em `table(...)`: **a confirmar na V-01**.
- Cores do sistema seguem o perfil de referência (V-04).
- Nada disso é validação no PowerBuilder.

### Evidências (somente locais)

- `pnpm test:run`: 973/973 testes em 65 arquivos (27,4 s) na revalidação após o ciclo 1; depois, 34/34 nos testes de Padrões após os ajustes do ciclo 2.
- `pnpm typecheck` ok; `pnpm lint` com 0 erros e 2 avisos preexistentes (`ado-markdown/index.tsx:71` e o `useMemo` de `impact` em `Workspace.tsx`); `pnpm build` ok.
- Exportação e reimportação: `tests/features/datawindow-srd-reader-lab/standards/standards.test.ts` (cenários A a H) e `standards-panel.test.tsx` (análise, menu contextual, prévia, uma operação, desfazer e refazer, exportar, reimportar, Column nova com padrão, aplicação individual, Ignorar).
- Revisões: `et-revisor-tecnico` (ciclo 1 CORRIGIR, ciclo 2 APROVADO); `et-revisor-qualidade` (CORRIGIR sem bloqueantes; privacidade sem exposição).

### Publicação

- Pendente: commit, PR, CI, merge e deploy ainda não feitos.
- V-01, G-01, V-03, V-04, V-05, F1-06, F2-02 e DP-09 sem mudança.

## 0.1.0-beta.6 — lateral de detalhes, janela de Padrões e laterais redimensionáveis

### Objetivo

Deixar o editor menos carregado para o PO sem perder recursos técnicos, e dar mais liberdade para distribuir o espaço entre estrutura, desenho e propriedades. Não altera parser, exportação nem regras de padrões.

### O que foi feito

- **Lateral direita** (`Workspace.tsx`): o seletor Simples/Avançado e o botão **Padrões** ficam no topo da lateral, em todas as abas. No modo Editar com Simples, só **Propriedades** fica fixa; **Alterações (n)**, **Origem no SRD**, **Diagnósticos (n)** e **Arquivo** ficam no menu **Mais** (contadores no menu e no nome acessível do botão; badge de alterações no botão). A aba aberta pelo Mais aparece na barra enquanto estiver ativa. No Avançado, todas ficam diretas. No modo Visualizar, Origem e Diagnósticos vão para o Mais quando "Mostrar itens técnicos" está desligado. Nada foi removido.
- **Janela de Padrões** (`components/StandardsDialog.tsx`, renomeado de `StandardsPanel.tsx`; placement `wide` em `src/components/ui/dialog.tsx`: até 1400 px, 95vw x 90vh, quase a tela toda em telas pequenas):
  - cabeçalho com título, arquivo, perfil, estado da análise, Simples/Avançado, menu **Perfil** (carregar, exportar, usar demonstração) e fechar;
  - resumo com 5 estados que filtram a lista; busca; filtros secundários (tipo de campo, só com aplicação segura, mostrar regras conformes);
  - lista com Campo, Categoria, Situação, Resumo e Ação, com marcar seguras por Column e **Aplicar (n)** por Column;
  - detalhes da Column (FieldForm e regras com atual, recomendado, motivo, bloqueio e informação pendente) e **Nova Column com padrão**;
  - rodapé com Desfazer/Refazer, Selecionar seguras e Revisar e aplicar;
  - reaproveita as funções de `standards/` (`analyze`, `withPreflight`, `ordered`, `batchLabel`, `applyChanges` via `Workspace.applyStandards`): nenhuma regra nova ou duplicada.
  - O estado de apresentação fica em `components/standards-view.ts`, guardado pelo Workspace: fechar e reabrir mantém análise, informações, marcações, busca, filtros e item em detalhe. O aviso da última aplicação é limpo ao reabrir. As marcações usadas numa aplicação são descartadas (não voltam ao desfazer). **Escolher posição no desenho** fecha a janela.
- **Laterais redimensionáveis**: `src/components/ui/panel-resizer.tsx` (`role=separator`, `aria-valuenow/min/max`, `aria-controls`; ponteiro com captura quando disponível, com `pointerup`, `pointercancel` e `lostpointercapture` encerrando; body sem seleção durante o arraste, limpo também ao desmontar; mouse movido sem botão encerra um arraste que perdeu o soltar; um ponteiro por vez; teclado com setas de 16 px, Shift 64 px, Home/End). Limites em `components/panel-widths.ts` (função pura): mínimos de 190 px (estrutura), 270 px (detalhes) e 480 px (desenho); máximos de 40% e 45% da área e o que sobra com o desenho em 480 px e a outra lateral como está. Janela estreitada contém as duas laterais proporcionalmente e elas voltam ao alargar. As larguras ficam na página (`index.tsx`), só em memória, e valem entre arquivos na sessão. Abaixo de 880/1168 px de área, os painéis continuam flutuantes (comportamento anterior), com largura fixa.

### Decisões

- Versão **0.1.0-beta.6** (uma versão por entrega).
- Sem persistência em `localStorage` (regra de arquitetura).
- Padrões não reabre sozinho depois de inserir Column com padrão; a mensagem orienta a revisar em Padrões.
- Componentes reutilizáveis novos no design system: `PanelResizer`, `DropdownMenuItem`/`Separator`/`Note`, `DialogClose` e o placement `wide`.
- `isolation.test.ts` não foi afrouxado: o prop `history` foi renomeado para `undoRedo` para respeitar a regra.

### Evidências (somente locais)

- `pnpm test:run`: antes 973 testes em 65 arquivos (registro da 0.1.0-beta.5); depois 996/996 testes em 67 arquivos (30,7 s) na validação final; testes do Beta: 519 em 41 arquivos.
- Testes novos: `standards-dialog.test.tsx` (11 cenários), `details-layout.test.tsx` (10) e `components/panel-widths.test.ts` (7).
- `pnpm typecheck` ok; `pnpm lint` sem erros (avisos preexistentes em `Workspace.tsx`, `preserve-manual-memoization`, e em `ado-markdown`); `pnpm build` ok.
- Validação visual local no Chrome headless contra o servidor de desenvolvimento, com SRD fictício de 24 Columns: modo Simples, Mais aberto, Avançado, janela com lista, com detalhe, com filtros, Column classificada e prévia, laterais arrastadas para 372/485 px com desenho em 533 px, viewports de 1024 e 820 px e janela a 820 px. Nenhuma requisição externa e nenhum erro de página.
- Revisões: `et-revisor-tecnico` e `et-revisor-qualidade` aprovaram com ressalvas, sem bloqueantes. Corrigidos: salto do divisor com larguras contidas, marcações reaparecendo após desfazer, limpeza das classes do body ao desmontar, chaves duplicadas para Columns de mesmo nome, aviso antigo ao reabrir, prop morto `onSelect`, título duplicado para leitor de tela, atributo data renomeado, comentário sobre largura fixa no modo flutuante e captura de ponteiro tolerante a `NotFoundError`.

### Limitações

- As abas da lateral não têm navegação por setas (preexistente).
- Em telas pequenas, a lista e os detalhes da janela empilham e a lista fica baixa.
- O painel flutuante ignora a largura escolhida.
- As larguras não persistem após recarregar a página.
- O atalho Ctrl+Z não age dentro da janela de Padrões (use Desfazer/Refazer do rodapé).
- Esc dentro da busca limpa o campo e fecha a janela.

### Publicação

- Pendente. Commit e PR serão preparados com arquivos selecionados; merge e deploy dependem de autorização.
- V-01, G-01, V-03, V-04, V-05, F1-06, F2-02 e DP-09 sem mudança.
