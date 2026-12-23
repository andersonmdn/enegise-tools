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
