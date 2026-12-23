# DataWindow Editor — changelog

## 0.1.0-beta.6 — 2026-12-23

Editor menos carregado: lateral direita mais limpa, Padrões numa janela ampla e laterais com largura ajustável.

### Novo

- **Lateral de detalhes mais limpa no modo Simples:** Propriedades fica em destaque; Alterações, Origem no SRD, Diagnósticos e Arquivo ficam no menu **Mais**, com os contadores. A aba escolhida pelo Mais aparece na barra enquanto estiver aberta. No modo **Avançado**, tudo continua com acesso direto.
- O seletor **Simples / Avançado** e o botão **Padrões** ficam no topo da lateral, valendo para todas as abas.
- **Padrões numa janela ampla** (quase a tela toda): resumo com os cinco estados (Conforme, Divergente, Requer informação, Não verificável, Não aplicável), que também filtram a lista; busca por Column ou campo; filtros por tipo de campo e por aplicação automática segura; lista compacta com Campo, Categoria, Situação, Resumo e Ação; e, ao lado, os detalhes da Column escolhida (informações do campo e todas as regras, com valor atual, recomendado e motivo).
- Na janela: **Aplicar** uma regra, todas as seguras de uma Column (na lista) ou as marcadas, sempre com prévia e numa única entrada do Ctrl+Z; **Desfazer** e **Refazer** no rodapé; menu **Perfil** para carregar, exportar ou voltar à demonstração.
- Fechar e reabrir a janela mantém a análise, as informações dadas, as marcações, a busca e a Column em detalhe.
- **Laterais redimensionáveis:** arraste a divisória da estrutura ou dos detalhes (ou use as setas com o foco nela; Shift acelera, Home e End vão aos limites). O desenho ocupa o resto. Há larguras mínimas e máximas, e as escolhidas valem para os próximos arquivos enquanto a página estiver aberta (nada é guardado no navegador).

### Mudanças

- Padrões deixou de ser uma aba da lateral. "Escolher posição no desenho" (Nova Column com padrão) fecha a janela para o clique no desenho; depois de inserir, a lateral mostra as propriedades da Column nova.
- Em áreas estreitas, as laterais continuam abrindo por cima do desenho, com largura fixa.

## 0.1.0-beta.5 — 2026-12-23

Padrões de DataWindow: analisar a conformidade das Columns com um perfil de padrões e aplicar as recomendações escolhidas.

### Novo

- Aba **Padrões** no modo Editar: resumo (Columns analisadas, conformes, com divergências, que requerem informação, não verificáveis e regras não aplicáveis), sem percentual quando algo não pôde ser verificado.
- Cada Column mostra a **classificação** do campo (tabela de referência, Sim/Não, conjunto de opções, valor, número com máscara, data, data e hora, texto, texto com máscara) e de onde ela veio. Nada é deduzido do nome do campo: o que o SRD não informa é pedido.
- **Recomendações** com propriedade, valor atual, recomendado e motivo: cor de fundo e borda das Columns, borda dos Texts (FreeForm ou Tabular, informado), cor do DataWindow, alinhamento por tipo, TAG (com complemento de consulta F2 opcional), estilo de edição e suas propriedades, limite, Required, Format, máscara, valores da CheckBox, lista vinculada (DropDownDW), Initial, regra de validação por modelo e mensagem de validação.
- **Aplicar** uma recomendação, várias selecionadas ou todas as seguras, com prévia antes/depois. Tudo vira **uma única entrada do Ctrl+Z**; nada é aplicado pela metade, e cada alteração passa antes pela mesma conferência da exportação.
- **Aplicar padrão à Column** no menu contextual de uma Column.
- **Nova Column com padrão**: escolha o campo, informe o tipo e o que faltar, e posicione no desenho; a Column nasce configurada, na mesma operação da inserção.
- **Perfil de padrões em JSON**, carregado e exportado na própria aba (nada é enviado nem guardado). O perfil embutido é só de demonstração, fictício.
- Modo Simples com nomes comuns e modelos de validação; Avançado com os atributos do SRD, valores brutos e expressão personalizada (texto, nunca avaliado).

### Limitações

- NOT NULL e tamanho de campos numéricos não vêm do SRD: Required e Limit esperam a sua informação.
- Trocar o estilo de edição recria a Column (mesmo nome e campo) sem os atributos do estilo anterior. A lista de opções de RadioButtons e DropDownListBox nunca é criada: só é usada a que já existe.
- `initial`, `validation` e `validationmsg` são gravados na definição do campo em `table(...)`; essa forma, as demais formas gravadas e a troca de estilo ainda dependem de confirmação no PowerBuilder.

## 0.1.0-beta.4 — 2026-12-23

Ações direto sobre os controles, com o botão direito.

### Novo

- **Menu contextual** no desenho: botão direito num controle mostra só o que vale para ele (editar propriedades, duplicar, mover para banda, excluir). Cada item executa o mesmo comando da barra e do painel, com as mesmas verificações, e vira uma entrada do Ctrl+Z.
- Com **vários controles selecionados**, o botão direito num deles preserva a seleção e oferece as ações do conjunto: propriedades em lote, alinhar, distribuir, igualar largura e altura, mover para banda, duplicar e excluir. O que não se aplica aparece desabilitado, com o motivo.
- Botão direito no **espaço vazio de uma banda**: criar Text, Compute, Column (pelo campo), formas e controles no ponto do clique. O Compute pede a expressão antes de criar; a banda Detail cresce se o controle passar do fim dela.
- **GroupBox**: o botão direito no interior abre o menu do controle de dentro (ou o de criação, no vazio); a borda e o título abrem o do GroupBox.
- Menu também na lista **Bandas e controles**, com "Localizar no desenho".
- Modo **Simples** com as ações do dia a dia; **Avançado** acrescenta "Ver origem no SRD" e os diagnósticos do elemento. No modo Visualizar, o menu só mostra propriedades.
- Teclado: tecla de menu ou Shift+F10 no controle ou item com foco; setas, Enter e Esc; o foco volta ao elemento ao fechar.

### Mantido como antes

- Clique esquerdo, seleção, arraste e redimensionamento não mudaram. Campos de texto e painéis mantêm o menu do navegador.
- Não há "trazer para frente" nem "enviar para trás": mudar a ordem das instruções no SRD continua sem suporte comprovado.

## 0.1.0-beta.3 — 2026-12-23

Correção encontrada numa demonstração para uma PO.

### Corrigido

- A banda **Detail** cresce sozinha quando um controle passa do fim dela: ao arrastar (a borda acompanha o controle durante o arraste e as bandas seguintes descem), com as setas do teclado, ao mudar Y ou Altura no painel, ao criar, duplicar ou trazer controles de outra banda. A altura nova acomoda o controle mais baixo da banda, com uma pequena folga, e é gravada no `.srd` exportado.
- Mover controles para cima não diminui o Detail. Ctrl+Z desfaz o movimento e o crescimento juntos; Esc durante o arraste cancela os dois.
- Se a altura do Detail for uma expressão, ela não é alterada, e a barra de status avisa.

### Mantido como antes

- Cabeçalho, rodapé, resumo e bandas de grupo não crescem sozinhos. Para levar um controle do Detail a uma banda de baixo, use "Mudar de banda".

## 0.1.0-beta.2 — 2026-12-23

Experiência mais simples para Product Owners, a partir do retorno de uma PO.

### Novo

- Lista **Bandas e controles** no painel Estrutura: cada banda com os elementos visuais dela. Fonte de dados, metadados e instruções sem desenho ficam em "Mostrar itens técnicos", sem sair do documento nem da exportação.
- **Campos de dados** (modo Editar) com nome, tipo em texto e quantas vezes cada campo aparece no layout; o botão "Inserir" tem rótulo.
- Propriedades **Simples** (padrão no modo Editar): texto, formato, fonte, tamanho em pontos, negrito, itálico, sublinhado, cores, alinhamento, borda, visibilidade e medidas, com nomes comuns. **Avançado** mantém todas as propriedades do SRD. Os dois usam o mesmo documento, o mesmo histórico e a mesma exportação.
- Informações do campo de dados ao selecionar uma Column: nome, tipo e formato, sem alterar a fonte de dados.
- Versão e build visíveis ao lado do nome da ferramenta, com "Sobre esta versão".

### Corrigido

- GroupBox não captura mais o clique dos controles dentro dele: o interior deixa selecionar, mover e criar controles; a caixa é selecionada pela borda, pelo título ou pela lista.

### Mantido como experimental

- Toda a edição e a exportação de `.srd` (modo **Editar**). Não há "trazer para frente" nem "enviar para trás": mudar a ordem das instruções no SRD não tem suporte comprovado.

## 0.1.0-beta.1 — 2026-12-23

Primeira versão Beta, voltada à visualização por Product Owners.

### Novo

- Ferramenta **DataWindow Editor (Beta)** no menu, na página inicial e na busca (`#/tools/datawindow-beta`). O endereço antigo do laboratório redireciona.
- Tela de importação com arrastar e soltar e aviso de processamento local.
- Modo **Visualizar** (padrão), somente leitura, com painel de propriedades em linguagem simples e resumo do documento.
- **Modo apresentação** em janela inteira, com zoom, ajuste e navegação por bandas.
- **Imagem PNG** do DataWindow inteiro e **impressão** (inclusive PDF pelo navegador), geradas localmente.
- Cores pela fórmula documentada do PowerBuilder, cores do sistema por perfil de referência, transparência e modo de fundo, expressões identificadas como dinâmicas.
- Fontes com substitutos locais e aviso de substituição; alinhamento, rotação e bordas.
- Cores da folha e das bandas; linhas desenhadas na ordem do arquivo.
- Matriz de cobertura visual e aviso de representação parcial.
- Ajuda com guia rápido, limitações e privacidade.
- Pacote sintético de calibração de cores e fontes (cenário 08 do kit de validação).

### Mantido como experimental

- Edição de propriedades, mover, criar, duplicar, excluir e mudar de banda; exportação de um novo `.srd` (modo **Editar**).

### Pendente

- Validação manual no PowerBuilder 2022 R3 das cores (V-04) e das medidas (V-03).
