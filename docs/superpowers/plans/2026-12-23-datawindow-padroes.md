# DataWindow Editor Beta — Padrões de DataWindow (0.1.0-beta.5, 2026-12-23)

## Objetivo

Analisar as Columns de um SRD importado contra um **perfil de padrões**, explicar o que está
conforme, divergente ou depende de decisão humana, e aplicar as recomendações escolhidas no
documento de trabalho, numa única operação do histórico, com exportação e reimportação conferidas.

## Arquitetura

| Camada | Arquivo | Responsabilidade |
|---|---|---|
| Especificação de Column no SRD | `edit/column-spec.ts` | Nomes, formas de valor e famílias dos atributos de estilo de edição; leitura e escrita de `initial`, `validation`, `validationmsg` em `table(column=(...))`; troca de estilo de edição |
| Perfil | `standards/profile.ts` | Tipo do perfil, validação estrita do JSON importado, perfil de demonstração fictício |
| Classificação | `standards/classify.ts` | Fatos da Column (tipo, tamanho, estilo, editabilidade) e categoria, com a origem da informação |
| Analisador e regras | `standards/analyze.ts` | Regras gerais e por categoria; uma constatação por regra, com estado, atual, recomendado, motivo e alteração planejada |
| Modelos de validação | `standards/validation.ts` | Montagem de Validation Expression e Validation Message a partir dos modelos do perfil, sem avaliar nada |
| Aplicador | `standards/apply.ts` | Constatações escolhidas → uma `Operation`; confere com `compareTrees` antes de aceitar |
| Interface | `components/StandardsPanel.tsx` | Aba "Padrões": resumo, classificação, recomendações, seleção, prévia, aplicação |

O motor não conhece valores de nenhuma organização: tudo vem do perfil. Os componentes não
contêm regras.

## Decisões

1. **Perfil organizacional fora do Git e do bundle.** As regras recebidas são padrões de trabalho
   de uma organização e a autorização de divulgação não foi confirmada. O motor e um perfil de
   demonstração fictício são publicados; o perfil com os valores reais fica em
   uma pasta local ignorada pelo Git e é carregado pelo usuário, localmente, em JSON.
   Testes usam perfis sintéticos com valores diferentes.
2. **Nada é inferido pelo nome do campo.** Categoria vem do usuário, do perfil, do estilo de
   edição atual (marcada como inferida) ou do tipo (`date`, `datetime`).
3. **NOT NULL nunca é inferido.** O SRD não traz nulabilidade: Required depende sempre de
   informação do usuário. Tamanho só vem de `char(n)` ou do usuário.
4. **`initial`, `validation`, `validationmsg` ficam em `table(column=(...))`** (forma de exportação
   do PowerBuilder; a confirmar na V-01). A escrita troca só esses três atributos, reimprimindo a
   definição pelo próprio parser; `type`, `name`, `dbname`, `values`, `key` e o SQL nunca mudam.
5. **Troca de estilo de edição recria a Column.** A exportação não remove atributos de instruções
   existentes; trocar `edit.*` por `dddw.*` exige retirar os do estilo anterior. A Column é
   substituída, na mesma posição, por uma nova com os mesmos atributos (fora os do estilo anterior)
   e mesmo nome e `id`: a exportação registra uma exclusão e uma inclusão, já suportadas e
   conferidas. Aceitação pelo PowerBuilder: V-01.
6. **Atributos de estilo só entram na família atual.** Incluir `dddw.*` numa Column `edit` é
   recusado pela exportação (`itemDifference`), para nunca misturar estilos.
7. **Valores sem forma comprovada.** Inteiros e `yes`/`no` sem aspas, textos entre aspas, como nas
   fixtures. Validation Message é gravada como expressão de texto `'mensagem'`; aspas e `~` são
   recusados na mensagem para evitar escape em dois níveis.
8. **Lista de opções (`values`) nunca é criada.** RadioButtons e DropDownListBox só são aplicados
   quando a Column já tem a lista literal; senão a recomendação fica bloqueada com o motivo.
9. **Estilo do DataWindow (FreeForm/Tabular) é informado pelo usuário.** O SRD não distingue os dois
   (`processing=0` em ambos); Grid (`processing=1`) torna a regra de borda de Text não aplicável.

10. **TAG preenchido não é recalculado.** Sem descrição ou F2 informados, um TAG existente é
    Conforme; o complemento F2 é reconhecido pela forma do `f2Suffix` do perfil, nunca por um
    separador fixo no código.
11. **Column nova com padrão não herda do modelo** `tag`, `format`, `<estilo>.required` e
    `<estilo>.limit` (descrevem outro campo). Se o padrão for recusado no conjunto, a Column entra
    sem ele, com aviso.
12. **Conferência prévia barata.** Valores e inclusões já são conferidos pelo analisador; só a troca
    de estilo passa por `compareTrees` antes. A aplicação confere sempre o resultado inteiro.
13. **Perfil estrito.** Chaves desconhecidas, caracteres de controle e expressões de modelo
    desbalanceadas são recusados; mensagens de erro citam só o caminho e nomes de chaves.

## Revisões (et-review, ciclo 1)

- Técnica: TAG cortado por separador fixo, herança do modelo na Column nova, validação "não
  obrigatória" sem saber a nulidade, conferência prévia cara, reseleção após recriação, percentual
  sem as regras gerais, rótulo do histórico, `decimal(p,s)`, Column sem campo sem TAG: corrigidos.
- Qualidade: frases e combinações do perfil de teste próximas das regras reais trocadas por
  redação e subconjuntos diferentes; chaves de protótipo (`Object.hasOwn`); chaves desconhecidas;
  checagem estrutural dos modelos; rótulos acessíveis; lint (`no-control-regex`,
  `only-export-components`, `set-state-in-effect`): corrigidos.

## Dívidas registradas

- `analyze.ts` calcula limite, Required, máscara, CheckBox e DropDownDW em dois lugares
  (`derivedValues` para a troca de estilo e `familyFindings` para o estilo já correto).
- Constatações ignoradas se perdem quando a Column é recriada (identidade nova).
- `itemDifference` confere a família de cada atributo incluído só contra os atributos originais:
  duas inclusões de famílias diferentes numa instrução sem estilo passariam (os Padrões já impedem
  em `applyOne`; o catálogo geral não inclui atributos de estilo).

## Pendente

- Confirmação no PowerBuilder 2022 R3 (V-01) das formas gravadas, da localização de
  `initial`/`validation`/`validationmsg` e da troca de estilo por recriação.
- Autorização de divulgação do perfil organizacional.
