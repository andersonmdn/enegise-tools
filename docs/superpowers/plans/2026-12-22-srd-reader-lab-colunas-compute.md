# Laboratório de SRD — etapa 6: Columns, Compute e criação ampliada (2026-12-22)

> Detalhamento da etapa 6 do Laboratório de Leitura de SRD (`src/features/datawindow-srd-reader-lab/`, rota `#/prototypes/srd-reader-lab`, branch `feat/srd-reader-lab`; publicação registrada no plano de acompanhamento, documento local). Exceção registrada antes da implementação no plano de acompanhamento do DataWindow Editor (seção 8.3, linha de 2026-12-22 "Columns, Compute e criação ampliada").
>
> **Nada aqui conclui F1-05 a F1-08, F3-xx, V-01, G-01, V-03 ou V-04.** Gramática e parser não foram alterados. A conversão de unidades (`rendering/units.ts`) não foi alterada.

## Ponto de partida

- Etapa 5 publicada em `main` (PR #4, merge `779a567`).
- **Validação manual parcial informada pelo responsável:** no laboratório, um elemento foi criado e outro teve a posição alterada; o SRD exportado foi importado corretamente no PowerBuilder 2022 R3. Tipo do elemento e caminho de importação não informados. Registrada no plano (F0-05) como evidência parcial; V-01 e G-01 continuam pendentes.

## Regras adotadas para Column e Compute

- Column nova recebe o `name` do campo de `table(...)` apontado por `id`, forma observada em SRDs exportados pelo PowerBuilder (evidência só no plano local).
- Dois objetos visuais para o mesmo campo **não** têm regra comprovada: DP-09 continua aberta e decide isso no PowerBuilder.
- `format` e `tabsequence` são atributos de Column e Compute; `expression` é atributo de Compute.
- A evidência local que apoiou essas regras fica registrada só no plano de acompanhamento (documento local), sem nomes nem trechos de arquivos.

## Arquitetura

O estado continua sendo a `SrdTree` do parser fiel; toda operação é função pura `(árvore, mint) => árvore` pelo mesmo histórico (`use-editor.ts`).

| Módulo | Papel |
|---|---|
| `model/fields.ts` | `dataFields`: campos de `table(...)` com `id`, nome, tipo e objetos visuais ligados; `fieldOfColumn` |
| `edit/templates.ts` | Catálogo de criação (`CREATABLE`: tipo, paleta, o que o usuário informa, texto inicial) e `pickTemplate` (regras do modelo); `inheritedToReview` |
| `edit/references.ts` | Léxico de expressões (`tokenize`), citações (`referencesIn`: valor, propriedade, nome em texto, lista), `scanReferences`, `removalImpact` (bloqueio ou aviso), `brokenReference` (conferência da exportação) |
| `edit/structure.ts` | `createControl` generalizado (Column com campo, Compute com expressão), `columnCreationProblem`, `tableColumnsOf`, `DUPLICABLE_KEYWORDS`/`ADDABLE_KEYWORDS`; `compareTrees` confere Column nova e referências quebradas |
| `edit/properties.ts` | Grupos Comportamento e Estilo de edição; definições com `kinds` (edição contextual centralizada); `format` incluível em Column e Compute; `EDIT_STYLE_PREFIXES` (fonte única) |
| `components/FieldsPanel.tsx` | Aba "Campos" no painel lateral |
| `components/ExpressionDialog.tsx` | Expressão do Compute novo |
| `components/PropertiesPanel.tsx` | Campo de dados da Column, referências conhecidas, aviso de atributos herdados |

Unidades: a criação recebe do desenho valores já convertidos para a unidade nativa (`fromDisplay*`), como na etapa 5; nada novo converte unidades.

## Comportamento

### Campos e Column
- Aba **Campos (N)** ao lado de Estrutura: nome, `id`, tipo (`type=` como está) e onde o campo aparece no layout, com links. Selecionar o nome mostra a definição (somente leitura).
- **Inserir** (por campo): disponível só quando o campo ainda não tem objeto visual, tem nome válido, o nome não está em uso (RN-06) e existe um modelo. Clique ou arraste numa banda cria a `column(...)` copiada do modelo, com `id` do campo, `name` do campo, banda e posição novos. `table(...)`, SQL e definições nunca mudam (RN-04).
- **Modelo de Column:** Column do arquivo ligada a um campo, com posição literal, sem `~t`/`$$HEX$$` e com estilo de edição simples (`edit.*` ou nenhum). Máscaras, listas e DropDownDataWindow ficam de fora por serem próprios do campo de origem.
- **Duplicar Column:** indisponível (DP-09). Inserir um segundo objeto para um campo já representado: indisponível pelo mesmo motivo.
- **Excluir Column:** remove só o objeto visual (RN-03), depois da verificação de referências abaixo. O campo volta a aparecer como "Não usado no layout".
- Propriedades contextuais de Column: Campo de dados (campo, `id`, tipo), Formato, Ordem de tabulação, Protegido, Estilo de edição (valores brutos, sem enumeração inventada).

### Compute
- **Criar Compute** pela paleta: clique ou arraste numa banda abre o diálogo da expressão (obrigatória). A expressão do modelo nunca é copiada; o texto é gravado entre aspas com os escapes do SRD (`~"`, `~~`), sem avaliação.
- Edição da expressão (texto), posição, dimensões, fonte, formato e visibilidade pelo painel; Undo/Redo.
- O desenho mostra a expressão como texto (`=...`).

### Controles adicionais
- Paleta por categoria: **Texto e dados** (Text, Compute, Column), **Formas** (Line, Rectangle, RoundRectangle, Ellipse), **Controles** (Button, GroupBox, Bitmap).
- Todos pelo mecanismo de modelo do próprio arquivo. Modelos com atributo por expressão ou `$$HEX$$` são recusados (antes, Text podia cair num modelo com expressão). Sem modelo, a ação fica indisponível com o motivo.
- Texto inicial: Text "Texto", Button "Botão", GroupBox "Grupo" (como na etapa 5 para Text). Atributos herdados que dependem da origem aparecem num aviso "Herdados do modelo, revise" (`format`, `tabsequence`, `action`, `filename`, `tag`...).

### Dependências
- Fontes analisadas: `expression` de Compute, a parte de expressão (`~t`) de qualquer valor, `by=(...)` de `group`. Fora: `table(...)` (SQL, RN-07) e scripts do aplicativo.
- Léxico (textos com `~`, identificadores, números, símbolos), sem interpretador. `nome(` é função; `outro.nome` é propriedade de outro objeto.
- Ao excluir: Compute citado de qualquer forma → **bloqueado**; Column citada como `nome.propriedade` ou dentro de um texto → **bloqueada**; Column citada só pelo valor → **aviso** (a definição continua); demais controles citados → bloqueados; expressão não analisável → aviso "não verificado integralmente". Citações vindas de elementos excluídos junto não contam.
- A exportação repete a conferência (`brokenReference`): nenhum arquivo sai com referência conhecida quebrada.
- Painel "Referências conhecidas" para o elemento selecionado.
- Renomear continua não suportado (nome somente leitura).

### Exportação
`compareTrees` passa a aceitar `column(...)` nova somente se `id` aponta para campo existente, `name` é o do campo e é o único objeto visual daquele `id`; recusa também remoção que quebre referência conhecida. Demais conferências da etapa 5 inalteradas.

## Testes

| Arquivo | Cobertura |
|---|---|
| `tests/.../edit/references.test.ts` | Léxico, tipos de citação, fontes, `group by`, não verificável, bloqueio e aviso, exclusão conjunta, conferência na exportação |
| `tests/.../edit/creation.test.ts` | Campos, regras de modelo, Column (id, nome, `table` intacta, recusas, exportação recusa adulteração), Compute (escapes, recusas), Button/GroupBox/Ellipse/RoundRectangle/Bitmap exportáveis |
| `tests/.../structure-editing.test.tsx` | Cenários A (Column), B (Compute), C (controles adicionais) e D (dependências) na interface, cada um terminando em exportar e reimportar |

Fixture `STRUCTURE_SRD` (fictícia, `units=1`, UTF-16 LE com BOM, CRLF) em `tests/.../fixtures.ts`. Três testes existentes tiveram a expectativa ajustada a mudanças intencionais (mensagem DP-09, `tag` com editor de texto, link "Ver definição").

## Evidências (2026-12-22, somente locais, sem CI)

- `pnpm vitest run tests/features/datawindow-srd-reader-lab`: 254 testes em 22 arquivos.
- `pnpm test:run`: 707 testes em 46 arquivos. `pnpm typecheck` sem erro. `pnpm lint`: só o aviso anterior de `ado-markdown`. `pnpm build` sem erro.
- **Chrome headless sobre o build** (`vite preview`, DevTools Protocol), SRD sintético: 26 de 26 verificações — painel de campos, campo já usado indisponível (DP-09), Column criada e editada, Compute com expressão, Button, bloqueio de `c_total`, aviso e exclusão de Column, exportação UTF-16 LE com BOM e só CRLF, `table(...)` idêntica, linhas não tocadas presentes, reimportação, nenhuma requisição externa, nada em armazenamento, URL sem conteúdo. Roteiro e capturas só no diretório temporário da sessão.
- Nada disso é validação no PowerBuilder.

## Revisões (skill `et-review`)

- **Revisão 1 (correção):** conferidos `createControl`, `compareTrees`, regras de modelo, Undo/Redo e o caminho da exportação. Corrigidos: rótulo do histórico com ternários redundantes; lista de prefixos de estilo de edição duplicada e divergente (agora única em `properties.ts`); `edit.format` retirado da lista de revisão por falta de evidência.
- **Revisão 2 (qualidade e segurança):** mensagens citam só palavras-chave e nomes de objetos e atributos; nenhum valor, expressão ou SQL; sem rede, armazenamento ou console; exportação só ganhou conferências. Sem achados bloqueantes.

## Cenários preparados para o PowerBuilder 2022 R3 (computador do trabalho)

Roteiro **não executado**. Resultados: todos PENDENTES. Laboratório publicado: `https://andersonmdn.github.io/enegise-tools/#/prototypes/srd-reader-lab`.

### Preparação (uma vez)

1. Numa PBL de testes, criar uma DW **fictícia** do tipo External (sem banco), estilo Freeform ou Tabular, com quatro colunas: `nome_teste` (string), `qtd_teste` (long), `valor_teste` (decimal) e `data_teste` (date).
2. No Painter: manter `nome_teste` e `qtd_teste` na banda Detail com estilo de edição padrão (Edit); **apagar** do layout os objetos visuais de `valor_teste` e `data_teste` (os campos continuam na fonte de dados); acrescentar um Compute no Summary com `sum(qtd_teste for all)`; acrescentar um Button no Header.
3. Salvar e exportar como `d_lab_e6.srd` (este é o **original** de todos os cenários). Não usar DW real nem dados reais.

Os SRDs ficam só no computador do trabalho. O laboratório lê e exporta localmente, sem envio.

### Cenários (cada um isolado)

Para cada cenário: abrir `d_lab_e6.srd` no laboratório, fazer **só** a operação do cenário, exportar com o nome indicado, importar no PowerBuilder com **nome de objeto novo** (nunca sobre o original), abrir no Painter e na Preview e anotar: caminho (Import ou Edit Source), aceito/recusado, mensagem genérica da janela Output, e se só o objeto do cenário mudou.

| # | Arquivo exportado | Operação no laboratório | Conferir no PowerBuilder | Resultado |
|---|---|---|---|---|
| 1 | `d_lab_e6_c1.srd` | Aba **Campos** → Inserir `valor_teste` → clicar na banda Detail | Column `valor_teste` aparece no Painter e mostra dado na Preview; `table` e a lista de colunas iguais | PENDENTE |
| 2 | `d_lab_e6_c2.srd` | Como no 1, e depois alterar **Formato**, **Ordem de tabulação** e **Fonte** da Column nova | Propriedades com os valores informados | PENDENTE |
| 3 | `d_lab_e6_c3.srd` | **Criar Compute** no Summary com a expressão `count(nome_teste for all)` | Compute aceito; expressão igual à digitada | PENDENTE |
| 4 | `d_lab_e6_c4.srd` | Selecionar o Compute existente e trocar a expressão para `sum(qtd_teste for all) * 2` | Expressão igual à digitada | PENDENTE |
| 5 | `d_lab_e6_c5.srd` | **Criar Button** no Header e trocar o texto | Button novo com o texto; revisar `action` herdada do modelo | PENDENTE |
| 6 | `d_lab_e6_c6.srd` | Selecionar a Column `qtd_teste` e **Excluir** (o laboratório deve avisar que o Compute cita o valor e pedir confirmação) | Objeto visual sumiu; `qtd_teste` segue na lista de colunas; Compute continua válido | PENDENTE |
| 7 | — | Reabrir no laboratório cada arquivo exportado | Campos e objetos como exportados | PENDENTE |

Opcional, se houver tempo: repetir o cenário 5 com GroupBox, Ellipse, RoundRectangle ou Bitmap (precisam de um objeto do mesmo tipo na DW para servir de modelo).

### DP-09 (no próprio PowerBuilder, não no laboratório)

Objetivo: saber como o PowerBuilder representa dois objetos visuais para o mesmo campo.

1. Abrir `d_lab_e6` no Painter, selecionar a Column `nome_teste`, copiar e colar (ou duplicar) na banda Detail.
2. Salvar e exportar como `d_lab_e6_dp09.srd`.
3. Abrir o arquivo num editor de texto e anotar só a forma das duas instruções `column(...)`: o `id` de cada uma e o `name` de cada uma (por exemplo, se a cópia recebe `nome_teste_1` com o mesmo `id`).
4. Anotar se o PowerBuilder aceitou, recusou ou impediu a operação.

Resultado: PENDENTE. O laboratório só libera duplicar Column depois desse registro.

## Limitações

- Duplicar Column e segundo objeto para o mesmo campo: indisponíveis até DP-09.
- Column só com modelo de estilo `edit`; DWs cujas Columns usam só máscara, lista ou DropDownDataWindow não permitem inserir Column.
- Atributos do modelo (formato, ordem de tabulação, ação de botão, imagem, tag) são copiados como estão e sinalizados para revisão; o laboratório não confere `format` contra o tipo do campo.
- Análise de referências é léxica: não cobre SQL, scripts do aplicativo, Describe/Modify montados dinamicamente além do nome dentro de textos (tratado como bloqueio), nem expressões em `$$HEX$$` (aviso).
- Renomear objetos, mudar de banda, criar definição de campo (RN-05) e editar `table(...)` continuam fora de escopo.
- Inserção de atributos ausentes continua restrita ao catálogo; `format` passa a incluível em Column e Compute.
- Pendente de ambiente externo: os cenários acima no PowerBuilder 2022 R3 (V-01 continua pendente).

## Próximo incremento recomendado

Levar ao PowerBuilder os cenários 1 a 6 e responder DP-09 (cenário 8). Com DP-09 respondida, liberar duplicação de Column e segundo objeto por campo; depois, mudança de banda com verificação de referências e Column com estilos não simples (copiando o estilo do próprio campo, quando ele já tiver objeto visual).
