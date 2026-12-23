/**
 * Cenários do kit de validação do Laboratório de SRD (etapa 7) e do pacote de calibração do Beta. Os arquivos ficam em
 * `public/validation/datawindow/` e são inteiramente sintéticos (DataWindow External, sem banco
 * e sem SQL). O texto de cada SRD e a conferência no laboratório estão em
 * `tests/features/srd-validation-kit/`.
 */

export const KIT_FOLDER = 'validation/datawindow/'

export interface KitScenario {
  readonly number: string
  readonly title: string
  readonly file: string
  /** O que o cenário verifica no PowerBuilder. */
  readonly objective: string
  /** Operação a fazer no laboratório antes da segunda importação. */
  readonly labAction: string
  /** Nome sugerido para o arquivo exportado pelo laboratório. */
  readonly exportName: string
  readonly expected: string
  readonly observe: string
  readonly extras?: readonly { readonly file: string; readonly label: string }[]
}

export const BITMAP_FILE = 'val07_imagem.bmp'

export const KIT_SCENARIOS: readonly KitScenario[] = [
  {
    number: '01',
    title: 'Column repetida',
    file: 'val07_01_column_repetida.srd',
    objective: 'Um campo de table(...) com dois objetos visuais: mesmo id, nomes situacao e situacao_1, posições, alinhamento, estilo e fonte próprios.',
    labAction: 'Aba Campos → "Inserir outro objeto de situacao" → clicar no Detail (cria situacao_2). Mudar X da cópia.',
    exportName: 'val07_01_lab.srd',
    expected: 'Importa sem erro; o Painter mostra dois (depois três) objetos do campo situacao; a lista de colunas tem só codigo e situacao.',
    observe: 'Nome de cada objeto, coluna associada (id) e se digitar num objeto altera o outro na Preview.',
  },
  {
    number: '02',
    title: 'Compute',
    file: 'val07_02_compute.srd',
    objective: 'Compute no Detail e no Summary, um deles citando outro Compute, com formato e fonte.',
    labAction: 'Selecionar c_total_mais → trocar a expressão para "c_total * 3" e o Formato para "#,##0.00". Duplicar c_dobro.',
    exportName: 'val07_02_lab.srd',
    expected: 'Expressões iguais às do arquivo (e às digitadas); Compute duplicado com nome novo.',
    observe: 'Texto da expressão no Painter (Properties → Expression), formato e posição.',
  },
  {
    number: '03',
    title: 'Formas geométricas',
    file: 'val07_03_formas.srd',
    objective: 'Line, Rectangle, RoundRectangle e Ellipse com cor, espessura e estilo do traço, preenchimento e raio dos cantos.',
    labAction: 'Selecionar rr_moldura → trocar o raio horizontal (ellipsewidth) para 80 e a cor do traço para 255. Mover oval_marca 100 unidades para a direita.',
    exportName: 'val07_03_lab.srd',
    expected: 'As cinco formas importam com as propriedades do arquivo; depois, com as alteradas.',
    observe: 'Pen (Style, Width, Color), Brush (Hatch, Color), Corner Height/Width e posição. Diferença de desenho no laboratório não é erro de importação.',
  },
  {
    number: '04',
    title: 'Bitmap',
    file: 'val07_04_bitmap.srd',
    objective: 'Bitmap no Header com filename relativo ("val07_imagem.bmp"). A forma relativa não tem evidência em exportação real: é o que este cenário verifica.',
    labAction: 'Mover p_teste para o Detail (Banda: Detail). O laboratório não altera filename.',
    exportName: 'val07_04_lab.srd',
    expected: 'Importa sem erro. A imagem só aparece se o PowerBuilder achar o arquivo pelo caminho relativo.',
    observe: 'Se a importação foi aceita e, separadamente, se a imagem apareceu. Imagem ausente: anotar e testar trocando, no Painter, o File Name pelo caminho completo do BMP salvo.',
    extras: [{ file: BITMAP_FILE, label: 'Imagem de teste (BMP 32×32, sintética)' }],
  },
  {
    number: '05',
    title: 'Mudança de banda',
    file: 'val07_05_bandas.srd',
    objective: 'Controles em Header, Detail, Summary, Footer e nas bandas do grupo 1 (header.1 e trailer.1).',
    labAction: 'Mover t_titulo para o Detail, r_marca para o Footer, l_rodape para o Summary e t_grupo para trailer.1 (um de cada vez, pelo seletor Banda).',
    exportName: 'val07_05_lab.srd',
    expected: 'Cada controle aparece na banda nova, com o mesmo nome e dentro da altura da banda.',
    observe: 'Banda de cada controle no Painter e a posição vertical (y) relativa à banda.',
  },
  {
    number: '06',
    title: 'Combinado',
    file: 'val07_06_combinado.srd',
    objective: 'Column repetida, Compute, formas, Bitmap e grupo no mesmo documento.',
    labAction: 'Duplicar situacao_1, mover c_dobro para o Summary e criar um Rectangle (modelo do arquivo) no Footer.',
    exportName: 'val07_06_lab.srd',
    expected: 'Importa sem erro; todos os objetos presentes, com as alterações.',
    observe: 'Lista de colunas igual (codigo, situacao, quantidade) e nenhum objeto perdido.',
    extras: [{ file: BITMAP_FILE, label: 'Imagem de teste (mesma do cenário 04)' }],
  },
  {
    number: '08',
    title: 'Calibração de cores e fontes (Beta)',
    file: 'val08_01_cores_fontes.srd',
    objective:
      'Cores RGB conhecidas e intermediárias, cores do sistema (inclusive com bytes baixos), transparência e modos de fundo 0, 1 e 2, uma cor por expressão, fontes, alinhamentos, bordas e cores de banda. Serve à V-04: confirma ou corrige as regras de cor e fonte do Beta.',
    labAction: 'Nenhuma: abrir no DataWindow Editor (Beta), modo Visualizar, e comparar lado a lado com o Painter e a Preview.',
    exportName: 'não se aplica',
    expected: 'Importa sem erro no PowerBuilder 2022 R3. Anotar, por amostra, a cor exibida no Painter e na Preview.',
    observe:
      'Cor de cada retângulo (em especial os de cor do sistema), se o texto de modo 1 fica transparente e o de modo 2 opaco, a cor do texto por expressão no Painter e na Preview, as fontes substituídas e a posição vertical do texto nas caixas.',
  },
]

/** Endereço do arquivo publicado, relativo à base do Vite (`/enegise-tools/` no GitHub Pages). */
export function kitUrl(base: string, file: string): string {
  return `${base.endsWith('/') ? base : `${base}/`}${KIT_FOLDER}${file}`
}
