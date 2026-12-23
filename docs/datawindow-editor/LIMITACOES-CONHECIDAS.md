# DataWindow Editor (Beta) — limitações conhecidas

Linguagem simples, para quem usa a ferramenta. Detalhes técnicos: [plano do Beta](../superpowers/plans/2026-12-23-datawindow-beta.md).

## A aparência é aproximada

- **Medidas**: a conversão das unidades do PowerBuilder para a tela segue uma referência ainda não conferida no PowerBuilder. Posições e tamanhos podem diferir um pouco.
- **Cores do sistema** (como "fundo da janela" e "face de botão"): no PowerBuilder dependem do tema do Windows de quem usa. Aqui aparecem com as cores padrão do Windows 10/11, tema claro.
- **Fontes**: se a fonte original não estiver instalada, o navegador usa uma parecida, e o painel avisa. Mesmo com a fonte instalada, o desenho das letras pode diferir um pouco do Windows.
- **Posição vertical do texto** dentro da caixa ainda não foi conferida no PowerBuilder.

## O que não é mostrado

- **Dados**: colunas mostram o nome do campo, como no Painter. Nenhum banco de dados é acessado.
- **Cálculos**: campos calculados mostram a expressão; nada é calculado.
- **Condições**: cores, fontes e visibilidade que dependem de condições aparecem com o valor padrão e são marcadas como "dinâmicas".
- **Imagens**: nunca são carregadas, por segurança. Aparece uma caixa com o nome da imagem.
- **Relatórios aninhados, gráficos e objetos OLE**: aparecem como caixas de aviso, com o tamanho declarado.
- **Listas, caixas de seleção e botões de opção** dentro de colunas aparecem como caixa simples.
- **Fundos em degradê e transparência parcial** não são desenhados.

## Arquivos que podem não abrir

- Alguns estilos de DataWindow (por exemplo, Crosstab) ainda não são lidos. Nesse caso nada é desenhado, para não mostrar um resultado incompleto.
- Arquivos acima de 10 MB são recusados.
- Codificações aceitas: UTF-8 e UTF-16 (como o PowerBuilder exporta).

## Edição

A edição (modo **Editar**) é experimental. Um arquivo exportado por ela ainda não tem validação completa no PowerBuilder.

### Limitações da edição na versão 0.1.0-beta.3

- **Trazer para frente / enviar para trás** não existe: ainda não se sabe se a ordem das instruções no arquivo representa a ordem visual no PowerBuilder.
- O modo **Simples** das propriedades não mostra propriedades que não existem no arquivo (use o **Avançado** para incluí-las) e não tem **Mudar de banda**.
- **Mostrar itens técnicos** vale para a lista de bandas e controles e para a lista de campos de dados.
- Ao escolher uma cor do sistema, ela passa a ser gravada como cor fixa (RGB).
- Borda e alinhamento com códigos fora das listas conhecidas só podem ser vistos e alterados no modo **Avançado**.
- Só a banda **Detail** cresce sozinha quando um controle passa do fim dela; nenhuma banda diminui sozinha. Altura do Detail definida por expressão não é alterada.
- O código de build exibido em "Sobre esta versão" numa versão local reflete o último commit, com aviso quando há alterações não salvas no Git.

### Limitações dos menus de botão direito (0.1.0-beta.4)

- Não há **trazer para frente / enviar para trás**: a ordem das instruções no SRD não tem suporte comprovado como ordem visual.
- **Criar** pelo menu usa o tamanho do modelo no ponto do clique; as dimensões se ajustam depois, pelas alças ou pelas propriedades.
- **Column** pelo menu exige escolher o campo.
- **Compute** pede a expressão antes de criar.
- O menu não aparece em campos de texto: ali vale o menu do navegador.
- Itens indisponíveis aparecem desabilitados, com o motivo.

### Limitações dos Padrões (0.1.0-beta.5)

- Os padrões vêm de um **perfil em JSON** que a equipe carrega no navegador. O perfil da organização não é publicado; o aplicativo traz só uma demonstração fictícia.
- O editor **não inventa** valores. Ele pede a informação quando faltam: classificação da Column (quando o estilo e o tipo não bastam), se o campo aceita nulo (NOT NULL), tamanho de campos numéricos, formato, máscara, valores e estado inicial da CheckBox, DataWindow e colunas de exibição e de dados da lista, opções por linha, regra de validação, mensagem, TAG e estilo da tela (FreeForm ou Tabular).
- Trocar o estilo de edição de uma Column **recria** a Column.
- A lista de valores (`values`) nunca é criada.
- Onde o PowerBuilder espera Initial, Validation e Validation Message na definição da tabela, e a forma gravada de alguns atributos, ainda **não foram confirmados** no PowerBuilder. Teste o arquivo exportado antes de usar.
- As cores do sistema seguem o perfil de referência, ainda sem validação no PowerBuilder.
- Aplicar um padrão altera o documento de trabalho: revise a prévia e use Desfazer se não gostar do resultado.

### Limitações da lateral, da janela de Padrões e das laterais redimensionáveis (0.1.0-beta.6)

- As abas da lateral não têm navegação por setas.
- Em telas pequenas, a lista e os detalhes da janela de Padrões empilham, e a lista fica baixa.
- O painel flutuante (telas estreitas) ignora a largura escolhida.
- As larguras das laterais não persistem após recarregar a página.
- O atalho Ctrl+Z não age dentro da janela de Padrões: use os botões Desfazer e Refazer do rodapé.
- Esc dentro da busca limpa o campo e fecha a janela.

## Privacidade

O arquivo é processado só no navegador; a importação não envia o conteúdo e nada fica guardado. O aplicativo é publicado na internet, e a página não é privada. Extensões do navegador têm regras próprias. O uso com arquivos da empresa depende da política da empresa.
