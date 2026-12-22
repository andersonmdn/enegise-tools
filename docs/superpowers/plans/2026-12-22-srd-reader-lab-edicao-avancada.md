# Laboratório de SRD — etapa 5: edição avançada (2026-12-22)

> Detalhamento da etapa 5 do Laboratório de Leitura de SRD (`src/features/datawindow-srd-reader-lab/`, rota `#/prototypes/srd-reader-lab`, branch `feat/srd-reader-lab`, **sem commit**). Exceção registrada antes da implementação no plano de acompanhamento do DataWindow Editor (documento local, seção 8.3).
>
> **Nada aqui conclui F1-05 a F1-08, F3-xx, V-01, G-01, V-03 ou V-04.** Gramática e parser não foram alterados.

## Objetivo

Seleção múltipla, movimento e redimensionamento em conjunto, teclado, alinhamento, distribuição, edição de propriedades em lote, inclusão de atributos ausentes, duplicação, exclusão e criação de controles, tudo pelo mesmo histórico e pela mesma exportação conferida da etapa 3.

## Arquitetura

O estado continua sendo uma `SrdTree` do parser fiel. Toda operação é uma função pura `(árvore, mint) => árvore`, aplicada por `use-editor.ts`.

| Módulo | Papel |
|---|---|
| `edit/structure.ts` | Escrever/acrescentar/remover atributos, remover e inserir instruções, duplicar (`cloneControl`, `uniqueName`), criar a partir de modelo, geometria nativa. `compareTrees` (o que mudou e se é suportado) e `expectedText` (texto esperado montado do original) |
| `edit/layout.ts` | Cálculos de layout em unidades nativas: `align`, `distribute`, `equalize`, `moveAll`, `resizeAll`, `clampDelta`, `layoutProblem` (por que uma ação não se aplica) |
| `edit/properties.ts` | `CATALOG`: propriedades editáveis, tipos compatíveis, editor, se pode ser incluída e restrições. `batchFieldsOf` (interseção e valores mistos), `encodeBatch` |
| `edit/export.ts` | Usa `compareTrees` + `expectedText`; mantém releitura, codificação, BOM e finais de linha da etapa 3 |
| `use-editor.ts` | Histórico único por instantâneos (antes/depois), entradas agrupadas (tecla mantida, arraste), limite de 200 (doc 04 §6); identidades novas `n<k>` |
| `components/selection.ts`, `canvas-model.ts` | Seleção (ids, referência, âncora), modos de clique |
| `components/LayoutToolbar.tsx`, `BatchPropertiesPanel.tsx` | Barra de layout e painel de propriedades em lote |

Unidades: os componentes só convertem na borda (`rendering/units.ts`: `toDisplay*`, `fromDisplay*`, `nativeStep`). Todos os cálculos de layout acontecem em unidades nativas; nada é arredondado fora da conversão de um deslocamento da tela.

## Comportamento

### Seleção
- Clique seleciona; Ctrl/Cmd+clique acrescenta ou retira; Shift+clique seleciona o intervalo na ordem de navegação; arrastar no fundo seleciona por área (Ctrl acrescenta).
- A seleção é a mesma no desenho e na árvore. A **referência** (último acrescentado) tem as alças e é a base de alinhar e igualar; os demais têm contorno tracejado.
- Clique sem arraste num controle da seleção múltipla seleciona só ele; arrastá-lo move todos.
- Esc: fecha painel flutuante → sai da ferramenta de criação → cancela o gesto em andamento → reduz a seleção à referência → limpa.

### Movimento e teclado
- Setas: 1 px de tela; Shift+setas: 10 px; Ctrl/Cmd+setas redimensionam. O passo é convertido para unidades nativas (mínimo 1 unidade).
- Tecla mantida (ou repetições até soltar) = uma entrada no Undo; soltar a tecla, perder o foco ou clicar encerra a entrada.
- Nada se move enquanto se digita em campo ou com diálogo aberto. Movimento limitado às bordas da banda de cada controle.
- Ctrl/Cmd+Z desfaz; Ctrl/Cmd+Shift+Z e Ctrl/Cmd+Y refazem; Delete exclui; Ctrl/Cmd+D duplica; PageUp/PageDown navegam.

### Alinhamento e distribuição
- Alinhar à esquerda, centro, direita, topo, meio e base pela referência (como no painter do PowerBuilder). Mínimo de 2 controles.
- Distribuir horizontal/vertical: mantém o primeiro e o último e iguala os espaços (mínimo 3), arredondando do acumulado.
- Igualar largura/altura pela referência (linhas recusadas: não têm largura e altura próprias).
- Recusado com motivo: bandas diferentes (exceto igualar), elementos sem posição literal (expressões), linhas onde não se aplica.

### Propriedades em lote
- Interseção das propriedades do catálogo compatíveis com todos os tipos selecionados; valor comum ou "Valores mistos"; "Ausente em X de N: será incluído neles ao aplicar".
- Aplicar grava em todos numa única entrada de Undo; qualquer valor recusado aborta tudo (transacional).
- Sem nada em comum (por exemplo banda + controle): explica e lista os elementos para voltar à seleção individual.

### Atributos ausentes
- Catálogo de inclusão (Text, Column, Compute): `font.face`, `font.height`, `font.weight`, `font.italic`, `font.underline`, `font.strikethrough`, `alignment`, `color`, `background.color` (com aviso: depende de `background.mode`), `border`, `visible`. Geometria, `pen.*` e `brush.*` só editáveis quando existem.
- Sem valor padrão inventado: o usuário informa o valor ao incluir. O atributo entra ao fim dos atributos, antes de `)`, com o espaço e o separador do último atributo.
- O painel distingue existente, ausente (seção "Propriedades ausentes no SRD") e incluído nesta sessão (selo "incluído", botão "Retirar").

### Elementos
- **Duplicar** (Text, Compute, Line, Rectangle, RoundRectangle, Ellipse, …): cópia logo após o original, identidade nova, nome único (`nome_1`, RN-06), deslocada 8 px de tela. Column não é duplicada (RN-04).
- **Excluir**: só controles desenhados com banda; Column remove só o objeto visual, a definição em `table(...)` fica (RN-03). Bandas, `table`, `datawindow`, grupos e instruções não interpretadas não são excluídos. Confirmação ao excluir mais de um.
- **Criar** Text, Line e Rectangle pela barra: clique (tamanho do modelo) ou arraste na banda. O novo controle é cópia de um controle do mesmo tipo do próprio arquivo (doc 04 §5: modelos vêm de uma DW salva pelo PowerBuilder), com banda, geometria, nome único e, no Text, texto inicial. Sem modelo no arquivo, a ação fica indisponível com o motivo. Entra depois do último controle.

### Exportação
`compareTrees` aceita só: valores trocados em atributos existentes; atributos do catálogo acrescentados ao fim; instruções de controle removidas pelas regras acima; instruções de controle novas com banda e quebra de linha antes, nome único. Qualquer outra diferença (ordem, espaços, atributo removido, palavra-chave fora da lista) bloqueia a exportação com a descrição. `expectedText` monta o texto esperado a partir do texto original; o arquivo gerado precisa ser igual a ele e ser relido pelo parser com a mesma estrutura.

## Testes

| Arquivo | Cobertura |
|---|---|
| `tests/.../edit/structure.test.ts` | Atributos, remoção, duplicação, criação, `compareTrees` (aceita e recusa), `expectedText` |
| `tests/.../edit/layout.test.ts` | Alinhar, distribuir, igualar, mover, redimensionar, limites, motivos de indisponibilidade |
| `tests/.../edit/batch.test.ts` | Interseção, valores mistos, ausentes, codificação |
| `tests/.../components/selection.test.ts` | Clique, Ctrl, Shift, área, remoção |
| `tests/.../advanced-editing.test.tsx` | Cenários A a F na interface, cada um terminando em exportar e reimportar |

Fixture `LAYOUT_SRD` (fictícia, `units=1`, UTF-16 LE com BOM, CRLF) em `tests/.../fixtures.ts`.

## Evidências (2026-12-22, somente locais, sem CI)

- `pnpm vitest run tests/features/datawindow-srd-reader-lab`: 226 testes passaram (eram 160 na etapa 3 e os da etapa 4).
- `pnpm test:run`: 679 testes em 43 arquivos passaram. `pnpm typecheck` sem erro. `pnpm lint`: só o aviso anterior de `ado-markdown`. `pnpm build` sem erro.
- **Chrome headless sobre o build** (`vite preview`, DevTools Protocol), SRD sintético: 32 de 32 verificações dos cenários A a F — seleção múltipla e sincronização com a árvore, teclado com uma entrada de Undo, Ctrl+Z/Ctrl+Y, alinhamento e distribuição, valores mistos e lote, inclusão de `font.italic`, duplicação, exclusão e restauração pelo teclado, criação por clique e por arraste; exportação com BOM UTF-16 LE, CRLF, `table`/`retrieve` e linhas não tocadas idênticas; reimportação com as posições; nenhuma requisição externa, nada em `localStorage`/`sessionStorage`, URL sem conteúdo. Capturas e roteiro ficaram só no diretório temporário da sessão, fora do repositório.
- Nada disso é validação no PowerBuilder.

## Revisões (skill `et-review`)

- **Revisão 1 (correção):** conferidos `compareTrees`/`expectedText` (remoção não deixa resto do original, item novo vai com a quebra do modelo), geometria (mínimo 1 unidade, limites de banda), teclado. Achados corrigidos: (1) clicar num controle já selecionado em seleção múltipla não permitia voltar à seleção simples — agora clique sem arraste seleciona só ele, arraste move todos; (2) excluir o controle com foco deixava o foco no `body` e Ctrl+Z deixava de funcionar — o foco passa à área de desenho; (3) keyup perdido fundia movimentos seguintes na mesma entrada do Undo — perder o foco ou clicar encerra a entrada; (4) `font.italic/underline/strikethrough` usavam campo numérico, agora 0/1 (Sim/Não). Testes acrescentados para os quatro.
- **Revisão 2 (qualidade e segurança):** sem `console`, armazenamento, rede ou avaliação de expressões no laboratório; mensagens de erro citam só palavra-chave e nome de atributo, nunca valores; ações indisponíveis continuam focáveis e explicam o motivo (`aria-disabled` + `title` + barra de estado). Sem achados bloqueantes.

## Limitações

- Criação depende de haver um controle do mesmo tipo no arquivo (doc 04 §5); Column, Compute e demais tipos não são criados. Duplicar não copia Column (RN-04).
- Excluir uma Column não verifica referências ao nome em expressões de outros controles.
- Alinhar/igualar seguem a referência; não há "alinhar à grade" nem ajuste automático de altura da banda.
- Controles com posição por expressão não se movem nem entram em alinhamento (explicado na interface).
- Duplicar e criar copiam todos os atributos do modelo, inclusive expressões (não executadas).
- `background.color` incluído pode não ter efeito sem `background.mode` adequado (aviso no catálogo).
- `edit/tree-edit.ts` (`applyEdits`, `diffTrees`, `replaceValues`) ficou só como apoio dos testes da etapa 3.
- Pendente de ambiente externo: abrir no PowerBuilder 2022 R3 os SRDs exportados com atributos incluídos, controles criados e excluídos (V-01).

## Próximo incremento recomendado

Levar ao computador do trabalho um SRD exportado pelo laboratório com cada tipo de operação (inclusão, duplicação, criação, exclusão) e registrar se o PowerBuilder o importa sem alteração (V-01). Depois, se confirmado: criação de Compute e Column a partir de modelo, e verificação de referências antes de excluir.
