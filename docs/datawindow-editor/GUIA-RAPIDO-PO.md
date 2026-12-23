# DataWindow Editor (Beta) — guia rápido

Endereço: <https://andersonmdn.github.io/enegise-tools/#/tools/datawindow-beta> (também no menu "Desenvolvimento" do EnergiseTools).

## 1. O que é

Uma ferramenta que abre um DataWindow exportado do PowerBuilder (arquivo `.srd`) e mostra como ele é visualmente: bandas, textos, campos, linhas e formas, com cores e fontes próximas das do PowerBuilder.

## 2. Para que serve

Para entender a estrutura visual de uma tela existente e usá-la como referência em protótipos, conversas sobre funcionalidades e alinhamento com o desenvolvimento. **Não substitui o PowerBuilder** e a aparência é aproximada.

## 3. Como abrir um arquivo

1. Abra o endereço acima.
2. Clique em **Selecionar arquivo .srd** ou arraste o arquivo para a página.
3. O desenho aparece no modo **Visualizar**.

O arquivo é lido só no seu navegador. A importação não envia o conteúdo, e nada fica guardado depois que a aba é fechada. O aplicativo em si é publicado na internet (GitHub Pages): a página não é privada nem exige login. Extensões do navegador têm as próprias regras de acesso. **Abrir arquivos da empresa depende da política da empresa.**

## 4. Como navegar

- A faixa à esquerda mostra as bandas (Header, Detail, Summary, Footer, grupos). Clique numa banda para selecioná-la.
- **Banda → ir para…** leva direto a uma banda.
- **PageDown/PageUp** ou as setas passam de um elemento para o próximo.
- O botão de painel à esquerda mostra a estrutura (lista de elementos).

## 5. Como usar o zoom

Use **−** e **+**, clique no percentual para voltar a 100%, ou **Ajustar à largura**.

## 6. Como consultar propriedades

Clique num elemento. O painel **Propriedades** mostra tipo, texto, campo associado, banda, posição, tamanho, fonte, cores, borda, formato e visibilidade. Sem nada selecionado, o painel mostra o resumo do documento: bandas, fontes usadas (e as substituídas) e o que foi ou não representado (aba **Documento**).

Propriedades "dinâmicas" dependem de condições do sistema; o desenho usa o valor padrão declarado e não calcula a condição.

## 7. Modo apresentação

**Apresentar** mostra só o DataWindow, na janela inteira, sem ferramentas. Há zoom, **Largura**, **Inteiro**, **Banda → ir para…** e **Tela cheia**. **Esc** sai.

## 8. Imagem e impressão

- **Imagem PNG**: escolha a escala e clique em **Gerar PNG**. A imagem tem o DataWindow inteiro, sem as ferramentas do editor, e é criada no seu navegador.
- **Imprimir**: abre a impressão do navegador. Para um PDF, escolha **Salvar como PDF**.

## 9. Limitações conhecidas

Ver [LIMITACOES-CONHECIDAS.md](LIMITACOES-CONHECIDAS.md).

## 10. Como reportar problemas

Descreva o que esperava ver e o que apareceu, o tipo de elemento (texto, coluna, linha…) e a propriedade envolvida (cor, fonte, posição). Envie ao responsável pela ferramenta pelos canais internos.

**Nunca anexe arquivos `.srd`, capturas de tela ou textos com dados da empresa.** Use apenas exemplos fictícios.

## Edição (experimental)

O modo **Editar (experimental)** permite mover, criar, excluir e alterar propriedades e exportar um novo `.srd`. Ainda não tem validação completa no PowerBuilder: use só para testes.
