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
- O painel à esquerda tem a lista **Bandas e controles**: mostra só as bandas do documento e, em cada uma, os elementos que aparecem no desenho. Clique num item para selecioná-lo no desenho.
- Marque **Mostrar itens técnicos** se precisar ver o restante (dados do arquivo, fonte de dados, colunas da tabela, grupos). Nada é apagado por estar oculto; se o item selecionado for técnico, a lista avisa.
- A versão da ferramenta aparece ao lado do nome, na barra superior (por exemplo, "Beta 0.1.0-beta.3"). Clique nela para abrir **Sobre esta versão**, com as novidades, o código do build e as limitações.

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

### Campos de dados

No modo Editar, a aba **Campos de dados** lista os campos do documento com o tipo em palavras comuns (por exemplo, "Texto (até 10 caracteres)") e se o campo é usado no desenho ("Usado 2 vezes no layout" ou "Não usado no layout"). O botão **Inserir** coloca o campo no desenho. No modo Visualizar, o campo aparece nas propriedades da coluna selecionada.

### Propriedades: Simples e Avançado

No modo Editar, o painel de propriedades tem duas opções:

- **Simples** (padrão): só o que normalmente se altera num protótipo, com nomes comuns. Conteúdo (texto exibido, título, formato), Aparência (fonte, tamanho, negrito, itálico, sublinhado, alinhamento, cores, borda, linha, mostrar elemento) e Layout (largura, altura e posição). Para uma coluna, há também as informações do campo, só para leitura.
- **Avançado**: o painel técnico completo, para quem conhece o PowerBuilder.

As duas opções mexem no mesmo documento, usam o mesmo **Desfazer/Refazer** e geram a mesma exportação. Se um valor não puder ser alterado com segurança no Simples (por exemplo, valores que dependem de condições), o painel indica **Ver no modo Avançado**.

### GroupBox

Os elementos dentro de um GroupBox agora podem ser selecionados normalmente. Para selecionar o próprio GroupBox, clique na **borda**, no **título** ou na lista **Bandas e controles**. Também é possível criar novos elementos dentro dele. Ainda não é possível trazer para frente ou enviar para trás.

### Botão direito

No modo Editar, clique com o botão direito para ver as ações do que está sob o ponteiro.

- **Sobre um controle:** propriedades, duplicar, mover para banda e excluir. Se o controle ainda não estava selecionado, ele passa a ser a seleção.
- **Com vários controles selecionados:** clicar com o botão direito num deles mantém a seleção e mostra alinhar, distribuir e igualar tamanhos.
- **No espaço vazio de uma banda:** criar controles naquele ponto.
- **Na lista Bandas e controles:** as mesmas ações, mais **Localizar no desenho**.
- **Pelo teclado:** tecla de menu ou **Shift+F10**; use setas, Enter e Esc.
- **No modo Visualizar:** só **Ver propriedades** (num controle) e **Selecionar banda** (no espaço vazio).

Ações indisponíveis aparecem desabilitadas, com o motivo.

### Padrões

Ajudam a deixar as Columns no padrão da equipe, sem precisar conhecer todos os detalhes técnicos.

1. No modo Editar, clique em **Padrões**, no topo da lateral de detalhes. Abre uma janela ampla.
2. Carregue o **perfil da equipe** (arquivo JSON) pelo menu **Perfil**. Ele é lido só no navegador. Sem perfil, há uma demonstração fictícia.
3. Leia o **resumo**: quantas Columns estão conforme e quantas divergem. Clicar num estado do resumo filtra a lista, e há uma busca para achar a Column. A lista fica ao lado dos detalhes da Column escolhida.
4. Onde faltar informação (por exemplo, se o campo aceita nulo, o formato ou a mensagem), o editor pergunta. Ele não inventa valores.
5. **Revise a prévia** e aplique em uma Column ou em lote. O lote é uma só alteração. No rodapé da janela, use **Desfazer** e **Refazer** (o Ctrl+Z não age dentro da janela).
6. Com o **botão direito** numa Column, use **Aplicar padrão à Column**.
7. Ao inserir uma Column, use **Nova Column com padrão** para já criá-la configurada.

Se fechar e reabrir a janela, a análise, as marcações, a busca, os filtros e a Column em detalhe continuam como estavam.

### Ajustar a largura das laterais

Arraste as divisórias entre a estrutura, o desenho e as propriedades para dar mais espaço a cada parte. Com o foco numa divisória, use as setas; **Shift** acelera, e **Home**/**End** vão ao mínimo e ao máximo. As larguras valem enquanto a página estiver aberta e não são guardadas ao recarregar.

### Abas da lateral de detalhes

No modo **Simples**, a lateral mostra só **Propriedades**. **Alterações**, **Origem no SRD**, **Diagnósticos** e **Arquivo** ficam no menu **Mais** (com os contadores). No **Avançado**, todas aparecem direto.

Lembre-se de que o arquivo exportado ainda não foi validado no PowerBuilder. Veja as limitações em `LIMITACOES-CONHECIDAS.md`.
