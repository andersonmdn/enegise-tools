# Laboratório de SRD — etapa 7: ampliação estrutural (2026-12-22)

> Detalhamento da etapa 7 do Laboratório de Leitura de SRD (`src/features/datawindow-srd-reader-lab/`, rota `#/prototypes/srd-reader-lab`, branch `feat/srd-reader-lab`). Exceção registrada antes da implementação no plano de acompanhamento do DataWindow Editor (seção 8.3, linha de 2026-12-22 "etapa 7").
>
> **Nada aqui conclui F1-05 a F1-08, F2-02, F3-xx, V-01, G-01, V-03, V-04 ou V-05, nem resolve DP-09.** Gramática e parser não foram alterados. A conversão de unidades (`rendering/units.ts`) não foi alterada.

## Referência técnica

O responsável disponibilizou uma DW real de teste, tratada como **DW_REFERENCE_LOCAL**: fica só no computador local, ignorada pelo Git, nunca copiada, nunca usada como fixture. Dela saíram só **formas** (palavras-chave, nomes de atributos do PowerBuilder, ordem relativa, presença de aspas e relações de identidade), por script local com saída de contagens. Nomes, textos, expressões, SQL e caminhos não foram registrados. Contagens agregadas e a evidência para DP-09 ficam só no plano de acompanhamento (documento local).

Exemplos usados, por nome genérico: `COLUMN_REPEAT_EXAMPLE`, `COMPUTE_EXAMPLE`, `GEOMETRIC_SHAPE_EXAMPLE` (Line, Rectangle, RoundRectangle, Ellipse), `BITMAP_EXAMPLE`.

## Matriz de cobertura (depois da etapa 7)

Legenda: **L** leitura, **D** desenho, **E** edição de propriedades, **C** criação, **Du** duplicação, **X** exclusão, **B** mudança de banda, **S** serialização conferida (exportar e reimportar). "PB" = validado no PowerBuilder 2022 R3.

| Tipo | L | D | E | C | Du | X | B | S | PB |
|---|---|---|---|---|---|---|---|---|---|
| Column | sim | sim | sim | modelo do próprio campo ou do arquivo | sim (mesmo `id`, `<campo>_N`) | só o objeto (RN-03) | sim | sim | pendente |
| Column repetida (mesmo `id`) | sim | sim | sim, por objeto | sim | sim | sim, definição fica | sim | sim | pendente (DP-09) |
| Compute | sim | expressão como texto | sim | arquivo ou sintético | sim | com dependências | sim | sim | pendente |
| Text | sim | sim | sim | arquivo ou sintético | sim | sim | sim | sim | parcial (F0-05) |
| Line | sim | traço, estilo, cor | sim | arquivo ou sintético | sim | sim | sim | sim | pendente |
| Rectangle / Ellipse | sim | traço, preenchimento | sim | arquivo ou sintético | sim | sim | sim | sim | pendente |
| RoundRectangle | sim | + raio dos cantos | sim (`ellipsewidth/height`) | arquivo ou sintético | sim | sim | sim | sim | pendente |
| GroupBox | sim | sim | sim | arquivo ou sintético | sim | sim | sim | sim | pendente |
| Bitmap | sim | marcador, imagem nunca carregada | geometria e atributos; `$$HEX$$` só leitura | arquivo ou sintético (pede o arquivo) | sim | sim | sim | sim, `filename` intacto | pendente |
| Button | sim | sim | sim | só com modelo no arquivo | sim | sim | sim | sim | pendente |

## Regras implementadas

### Columns repetidas
- Forma observada (`COLUMN_REPEAT_EXAMPLE`): duas instruções `column(...)` com o **mesmo `id`**; a primeira com `name` igual ao do campo, a segunda com `name` = `<campo>_1`; estilo de edição, formato, posição e fonte próprios de cada objeto; `table(...)` com uma só definição.
- **Identidade do campo:** `id=N` → N-ésima coluna de `table(...)`. **Identidade do objeto visual:** a instrução (chave da árvore) e o seu `name`, único no documento (RN-06). Independentes.
- Inserir (aba Campos) também para campo já representado: copia um objeto do **próprio campo** quando existe (leva o estilo de edição dele), senão o modelo geral de Column. Nome: o do campo, se livre; senão `<campo>_1`, `<campo>_2`...
- Duplicar Column: mesmo `id`, nome `<campo>_N` (o sufixo nunca é tirado do nome do campo).
- Aba Campos mostra a quantidade de objetos por campo (`N×`) e os links para cada um; o painel da Column lista os demais objetos do mesmo campo.
- Exportação (`compareTrees`): Column nova aponta para campo existente e tem o nome do campo ou `<campo>_N`; `id` de Column existente nunca muda (RN-02).
- Referências: Column com o nome do campo citada só pelo valor → aviso (a definição continua); Column com nome próprio (`<campo>_N`) → qualquer citação bloqueia a exclusão (o nome é só do objeto).

### Modelos sintéticos (`edit/synthetic.ts`)
- Text, Compute, Line, Rectangle, RoundRectangle, Ellipse, GroupBox e Bitmap: usados só quando o arquivo não tem modelo utilizável. O modelo do arquivo continua tendo prioridade.
- Atributos: só nomes observados em exportação do PowerBuilder 2022, na mesma ordem relativa, sem gradiente, `tooltip.*` e HTML. Valores neutros escritos pelo laboratório (preto, branco, fundo transparente, Arial 10 pt, traço contínuo, preenchimento sólido). Espessura do traço e raio dos cantos convertidos de pixels para a unidade nativa por `rendering/units.ts`.
- Lidos pelo próprio parser; criação insere depois do último controle ou, sem controles, depois de `table(...)`/última banda.
- Compute pede a expressão; Bitmap sintético pede o arquivo da imagem (texto gravado como está, nunca aberto).
- Column e Button sem modelo sintético: Column depende do estilo de edição do campo; Button não tem exportação real disponível para conferir a forma.

### Mudar de banda
- Painel (seletor "Banda", seleção simples ou múltipla) e arraste no desenho até outra banda (a banda de destino fica destacada). Grava `band` (mesma forma de aspas) e `y` relativo à banda nova, encaixando o grupo dentro dela; uma entrada de Undo.
- Só controles desenhados, de uma banda declarada para outra (`header`, `detail`, `summary`, `footer`, `header.N`/`trailer.N` de `group` com `level` literal). Camadas ficam de fora. A exportação repete a conferência.
- Nome, identidade, `id` e demais atributos não mudam: referências por nome continuam válidas.

### Formas e Bitmap
- Desenho (`rendering/shapes.ts`): `pen.color`, `pen.style`, `pen.width`, `brush.hatch`, `brush.color` e raio (`ellipsewidth`/`ellipseheight`). Cores RGB do PowerBuilder (0 a 16777215) traduzidas; cores do sistema e transparente ficam na cor neutra (V-04 pendente). Códigos de traço e preenchimento segundo o DataWindow Reference, só para o desenho.
- Painel: rótulos e dicas de `pen.style` e `brush.hatch`; `ellipsewidth`/`ellipseheight` editáveis em RoundRectangle (também em lote).
- Bitmap: seção "Origem da imagem" (referência externa com caminho absoluto ou relativo e extensão; `$$HEX$$` preservado e somente leitura; expressão). Nenhuma imagem é carregada: sem rede, sem caminhos locais, sem decodificação de `$$HEX$$` (V-05, F2-02).

### Dependências
- "Cita (N)": referências de saída do elemento (outros controles e campos citados), pelo mesmo léxico.
- Compute que cita Compute continua bloqueando a exclusão do citado; mudança de banda e duplicação não alteram nomes.

## Testes

| Arquivo | Cobertura |
|---|---|
| `tests/.../edit/stage7.test.ts` | Columns repetidas (leitura, nome, inserir, duplicar, excluir, referências), modelos sintéticos (parser, adaptador, documento sem controles, recusas), bandas (declaradas, mover, recusas, exportação, camada), `relocate`, referências de saída, aparência das formas |
| `tests/.../stage7-scenarios.test.tsx` | Cenários A a F na interface, cada um exportando e reimportando |
| `tests/features/srd-validation-kit/kit.test.ts` | Arquivos do kit iguais a `sources.ts`, BMP válido e as operações do roteiro (01 a 06) exportadas e reimportadas |
| `tests/features/srd-validation-kit/page.test.tsx` | Página do kit (links relativos à base, sem upload) e cada arquivo aberto pela interface do laboratório |

Fixtures fictícias `REPEAT_SRD` e `EMPTY_LAYOUT_SRD` em `tests/.../fixtures.ts`: reproduzem só a forma das estruturas observadas, com nomes e valores inventados. Testes anteriores ajustados a mudanças intencionais (Column repetida liberada, Line/Rectangle com modelo sintético, contagem de objetos na aba Campos).

## Evidências (2026-12-22, somente locais, sem CI)

- `pnpm vitest run tests/features/datawindow-srd-reader-lab`: 288 testes em 24 arquivos.
- Publicação com o kit: `pnpm test:run` com 763 testes em 50 arquivos; `typecheck` e `build` sem erro; `lint` só com o aviso anterior de `ado-markdown`. CI do PR registrado no plano de acompanhamento.
- Validação exploratória da DW_REFERENCE_LOCAL: só local, resultados agregados no plano de acompanhamento.
- Nada disso é validação no PowerBuilder.

## Cenários preparados para o PowerBuilder 2022 R3 (computador do trabalho)

Roteiro **não executado**: todos os resultados estão PENDENTES. Nenhuma compatibilidade é declarada antes da execução manual.

### Kit de validação (publicado com a aplicação)

Página: `#/prototypes/srd-validation-kit` (só links; não recebe arquivos). Arquivos em `public/validation/datawindow/`, servidos em `<base>/validation/datawindow/` (no GitHub Pages, `/enegise-tools/validation/datawindow/`). Todos sintéticos: DataWindow External, `units=0`, sem banco, sem SQL, sem `$$HEX$$`; UTF-16 LE com BOM e CRLF. Texto-fonte em `tests/features/srd-validation-kit/sources.ts`; `kit.test.ts` confere que os arquivos públicos coincidem byte a byte e executa cada operação do roteiro (exportar, reimportar, codificação, BOM, CRLF e `table(...)` iguais); `page.test.tsx` abre cada arquivo pela interface do laboratório. Conferido localmente, por script ignorado, que nenhum nome, texto ou expressão do kit (nem das fixtures da etapa 7) aparece na DW_REFERENCE_LOCAL.

| # | Arquivo | Conteúdo |
|---|---|---|
| 01 | `val07_01_column_repetida.srd` | Campo `situacao` com dois objetos (`situacao`, `situacao_1`), mesmo `id`, estilo, alinhamento e fonte próprios |
| 02 | `val07_02_compute.srd` | Compute no Detail e dois no Summary, um citando outro Compute |
| 03 | `val07_03_formas.srd` | Line, Rectangle (sólido e hachurado com traço tracejado), RoundRectangle, Ellipse |
| 04 | `val07_04_bitmap.srd` + `val07_imagem.bmp` | Bitmap com `filename` **relativo** (forma sem evidência em exportação real: é o que o cenário verifica) e imagem BMP 32×32 sintética |
| 05 | `val07_05_bandas.srd` | Controles em Header, Detail, Summary, Footer, `header.1` e `trailer.1` |
| 06 | `val07_06_combinado.srd` + `val07_imagem.bmp` | Column repetida, Compute, formas, Bitmap e grupo juntos |

Limitações conhecidas do kit: o cabeçalho `datawindow(...)` traz só os atributos já usados pelas fixtures (as exportações reais têm muitos outros, como `print.*`); se o PowerBuilder recusar, a recusa é do arquivo do kit e não do laboratório, e o próximo passo é exportar do PowerBuilder uma DW External fictícia equivalente. Button continua fora do kit (sem exportação real para conferir a forma).

### Roteiro

Em uma PBL de testes, para cada cenário:

1. **Importação do arquivo do kit** (verifica a sintaxe escrita à mão): Import do SRD baixado, com nome de objeto novo. Anotar: aceito/recusado e a mensagem genérica da janela Output.
2. **Operação no laboratório**: abrir o mesmo arquivo no laboratório, fazer **só** a operação indicada na página do kit e exportar com o nome sugerido (`val07_0N_lab.srd`).
3. **Importação do arquivo exportado** (verifica o editor): Import com outro nome novo. Anotar aceito/recusado; no Painter, as propriedades listadas em "Observar"; na Preview, só depois, e em linha separada.

Registro: uma linha por cenário e passo, com `Import kit: OK/FALHA`, `Import laboratório: OK/FALHA`, `Painter: igual/diferente (qual propriedade)`, `Preview: igual/diferente`. Erro de importação e diferença visual na Preview nunca são misturados. Nenhum conteúdo corporativo nas anotações.

| # | Operação no laboratório | Esperado no PowerBuilder | Import kit | Import laboratório |
|---|---|---|---|---|
| 01 | Inserir outro objeto de `situacao` no Detail; mudar X da cópia | Três objetos do campo (`situacao`, `situacao_1`, `situacao_2`); colunas só `codigo` e `situacao`; digitar num objeto reflete nos outros na Preview | PENDENTE | PENDENTE |
| 02 | `c_total_mais`: expressão `c_total * 3`, formato `#,##0.00`; duplicar `c_dobro` | Expressões iguais às digitadas; cópia com nome novo | PENDENTE | PENDENTE |
| 03 | `rr_moldura`: `ellipsewidth` 80, cor do traço 255; mover `oval_marca` | Pen, Brush, cantos e posição conforme o arquivo e as alterações | PENDENTE | PENDENTE |
| 04 | `p_teste` para o Detail | Importação aceita; imagem aparece **ou não** conforme o PowerBuilder resolver o caminho relativo (anotar separadamente; se não aparecer, testar o File Name com o caminho completo no Painter) | PENDENTE | PENDENTE |
| 05 | `t_titulo`→Detail, `r_marca`→Footer, `l_rodape`→Summary, `t_grupo`→`trailer.1` | Cada controle na banda nova, mesmo nome, dentro da altura | PENDENTE | PENDENTE |
| 06 | Duplicar `situacao_1`; `c_dobro`→Summary; criar Rectangle no Footer | Tudo presente; colunas iguais | PENDENTE | PENDENTE |

O cenário 01 com o arquivo exportado pelo laboratório é a evidência que falta para DP-09 (ver abaixo).

### DP-09: o que há de evidência (2026-12-22)

| Nível | Situação |
|---|---|
| Representação de Column repetida num SRD | **Observada** na DW_REFERENCE_LOCAL: mesmo `id`, nomes `<campo>` e `<campo>_1`, propriedades próprias, uma definição em `table(...)` |
| O PowerBuilder cria essas instâncias no Painter | **Declarada pelo responsável** (a DW de teste foi preparada no ambiente de trabalho); não acompanhada por exportação feita nesta análise |
| SRD exportado pelo laboratório aceito pelo PowerBuilder | **Não verificado**: cenário 01 (passo 3) e cenário 06 deste roteiro |

Recomendação técnica: manter a forma implementada (mesmo `id`, nome `<campo>_N`, `table(...)` intacta) e resolver DP-09 pelo responsável depois do cenário 01. O status oficial, V-01 e G-01 não mudam.

## Limitações

- DP-09 não resolvida: a forma vem de uma DW real, mas a decisão é do responsável; Column repetida exportada pelo laboratório ainda não foi importada no PowerBuilder.
- Aceitação da forma mínima dos modelos sintéticos pelo PowerBuilder: pendente (cenários 3, 4 e 6).
- Cópia de Column copia também expressões do objeto de origem; uma expressão que cite `nome_do_original.propriedade` continua citando o original.
- Durante o arraste entre bandas a prévia fica na banda de origem; a banda de destino é destacada e a posição final é calculada ao soltar.
- Cores do sistema não são traduzidas; códigos de traço e preenchimento são aproximação de desenho.
- `$$HEX$$` não é decodificado; nenhuma imagem é mostrada.
- Renomear, criar definição de campo (RN-05), editar `table(...)` e mover para camadas continuam fora de escopo.

## Próximo incremento recomendado

Sem depender do PowerBuilder: **Column com modelo sintético por estilo de edição** (`edit` simples) para DWs sem Column utilizável, **renomear objetos com atualização de referências conhecidas** (bloqueando quando houver referência não verificável) e **painel de ordem de tabulação** (reordenar `tabsequence` de várias Columns de uma vez). Com uma visita ao trabalho: os cenários 01 a 06 do kit e a decisão de DP-09.
