/**
 * Texto dos SRDs do kit de validação da etapa 7 (`public/validation/datawindow/`), inteiramente
 * sintético. Os arquivos públicos são este texto em UTF-16 LE com BOM e CRLF (a forma das
 * exportações do PowerBuilder 2022); `kit.test.ts` confere que coincidem byte a byte.
 *
 * Regras: DataWindow External (sem banco e sem SQL), `units=0` (unidades do PowerBuilder), nomes
 * e valores genéricos escritos aqui, atributos só com os nomes já usados pelo laboratório e
 * observados em exportações reais, sem `~t` e sem `$$HEX$$`. Nada vem de documento real.
 *
 * Exceção do pacote de calibração do Beta (`val08_01_cores_fontes.srd`, 2026-12-23): tem uma única
 * cor por expressão (`~t`), de propósito, para observar no PowerBuilder o valor padrão no Painter
 * e o resultado na Preview. A expressão é constante e não cita campos.
 */

const FONT = 'font.face="Arial" font.height="-10" font.weight="400" font.family="2" font.pitch="2" font.charset="0"'
const FONT_BOLD = 'font.face="Arial" font.height="-10" font.weight="700" font.family="2" font.pitch="2" font.charset="0"'
const BACK = 'background.mode="1" background.color="16777215"'

function header(object: string, comment: string): string[] {
  return [`$PBExportHeader$${object}.srd`, `$PBExportComments$${comment}`, 'release 22;', 'datawindow(units=0 timer_interval=0 color=16777215 processing=0 )']
}

function bands(heights: { header: number; summary: number; footer: number; detail: number }): string[] {
  return [
    `header(height=${heights.header} color="536870912" )`,
    `summary(height=${heights.summary} color="536870912" )`,
    `footer(height=${heights.footer} color="536870912" )`,
    `detail(height=${heights.detail} color="536870912" )`,
  ]
}

/** `table(...)` de DataWindow External: só as colunas, sem SQL. */
function table(columns: readonly [type: string, name: string][]): string[] {
  return columns.map(([type, name], index) => `${index === 0 ? 'table(' : ' '}column=(type=${type} updatewhereclause=yes name=${name} dbname="${name}" )`).concat([' )'])
}

function label(band: string, text: string, x: number, y: number, width: number, name: string): string {
  return `text(band=${band} alignment="0" text="${text}" border="0" color="0" x="${x}" y="${y}" height="64" width="${width}" html.valueishtml="0" name=${name} visible="1" ${FONT} ${BACK} )`
}

export interface KitSource {
  readonly file: string
  readonly lines: readonly string[]
}

/** Texto com borda de caixa, para observar fonte, alinhamento e corte do texto. */
function cell(band: string, text: string, x: number, y: number, width: number, name: string, extra: string): string {
  return `text(band=${band} alignment="0" text="${text}" border="2" color="0" x="${x}" y="${y}" height="64" width="${width}" html.valueishtml="0" name=${name} visible="1" ${extra} )`
}

/** Amostra de cor: retângulo preenchido e, ao lado, o número da cor como texto. */
function swatch(row: number, column: number, color: number, name: string): string[] {
  const x = 37 + column * 640
  const y = 20 + row * 100
  return [
    `rectangle(band=detail x="${x}" y="${y}" height="76" width="160" name=r_${name} visible="1" brush.hatch="6" brush.color="${color}" pen.style="0" pen.width="5" pen.color="0" background.mode="1" background.color="16777215" )`,
    `text(band=detail alignment="0" text="${color}" border="0" color="0" x="${x + 180}" y="${y + 6}" height="64" width="420" html.valueishtml="0" name=t_${name} visible="1" ${FONT} ${BACK} )`,
  ]
}

const ARIAL = (height: number, weight = 400, flags = '') =>
  `font.face="Arial" font.height="${height}" font.weight="${weight}" font.family="2" font.pitch="2" font.charset="0" ${flags}background.mode="1" background.color="16777215"`

/**
 * Pacote de calibração do Beta: cores RGB conhecidas e intermediárias, cores do sistema,
 * transparência e modos de fundo, uma cor por expressão, fontes, alinhamentos, bordas e cores
 * de banda. Abrir no PowerBuilder 2022 R3 e anotar a cor e o desenho observados (V-04).
 */
export const CALIBRATION_SOURCE: KitSource = {
  file: 'val08_01_cores_fontes.srd',
  lines: [
    ...header('d_val08_01_cores_fontes', 'Pacote de calibracao do Beta: cores e fontes (sintetico)'),
    'header(height=180 color="15780518" )',
    'summary(height=500 color="1073741824" )',
    'footer(height=100 color="536870912" )',
    'detail(height=1000 color="536870912" )',
    ...table([['long', 'codigo']]),
    `text(band=header alignment="0" text="Calibracao de cores e fontes" border="0" color="0" x="37" y="20" height="80" width="1500" html.valueishtml="0" name=t_titulo visible="1" ${ARIAL(-14, 700)} )`,
    ...swatch(0, 0, 255, 'vermelho'),
    ...swatch(0, 1, 65280, 'verde'),
    ...swatch(0, 2, 16711680, 'azul'),
    ...swatch(1, 0, 16776960, 'ciano'),
    ...swatch(1, 1, 12632256, 'cinza_claro'),
    ...swatch(1, 2, 8421504, 'cinza'),
    ...swatch(2, 0, 33023, 'laranja'),
    ...swatch(2, 1, 8388736, 'roxo'),
    ...swatch(2, 2, 15780518, 'azul_claro'),
    ...swatch(3, 0, 1073741824, 'sis_fundo_janela'),
    ...swatch(3, 1, 67108864, 'sis_face_botao'),
    ...swatch(3, 2, 33554432, 'sis_texto_janela'),
    ...swatch(4, 0, 268435456, 'sis_area_trabalho'),
    ...swatch(4, 1, 134217728, 'sis_rolagem'),
    ...swatch(4, 2, 276856960, 'sis_area_trabalho_bytes'),
    'rectangle(band=detail x="37" y="540" height="400" width="1900" name=r_fundo_vermelho visible="1" brush.hatch="6" brush.color="255" pen.style="5" pen.width="5" pen.color="0" background.mode="1" background.color="16777215" )',
    `text(band=detail alignment="0" text="modo 1 cor 65535" border="0" color="0" x="80" y="570" height="64" width="800" html.valueishtml="0" name=t_modo1 visible="1" font.face="Arial" font.height="-10" font.weight="400" font.family="2" font.pitch="2" font.charset="0" background.mode="1" background.color="65535" )`,
    `text(band=detail alignment="0" text="modo 2 cor 65535" border="0" color="0" x="980" y="570" height="64" width="800" html.valueishtml="0" name=t_modo2 visible="1" font.face="Arial" font.height="-10" font.weight="400" font.family="2" font.pitch="2" font.charset="0" background.mode="2" background.color="65535" )`,
    `text(band=detail alignment="0" text="modo 0 cor 65535" border="0" color="0" x="80" y="680" height="64" width="800" html.valueishtml="0" name=t_modo0 visible="1" font.face="Arial" font.height="-10" font.weight="400" font.family="2" font.pitch="2" font.charset="0" background.mode="0" background.color="65535" )`,
    `text(band=detail alignment="0" text="modo 2 transparente" border="0" color="0" x="980" y="680" height="64" width="800" html.valueishtml="0" name=t_transparente visible="1" font.face="Arial" font.height="-10" font.weight="400" font.family="2" font.pitch="2" font.charset="0" background.mode="2" background.color="553648127" )`,
    `text(band=detail alignment="0" text="cor por expressao" border="0" color="255~tif( 1 = 1, 16711680, 255 )" x="80" y="790" height="64" width="800" html.valueishtml="0" name=t_expressao visible="1" ${FONT} background.mode="2" background.color="16777215" )`,
    `text(band=detail alignment="0" text="texto em cor de sistema" border="0" color="33554432" x="980" y="790" height="64" width="800" html.valueishtml="0" name=t_texto_sistema visible="1" ${FONT} background.mode="2" background.color="67108864" )`,
    cell('summary', 'Arial 10 normal', 37, 20, 900, 't_arial10', ARIAL(-10)),
    cell('summary', 'Arial 10 negrito', 980, 20, 900, 't_arial10b', ARIAL(-10, 700)),
    cell('summary', 'Arial 8 italico', 37, 110, 900, 't_arial8i', ARIAL(-8, 400, 'font.italic="1" ')),
    cell('summary', 'Arial 12 sublinhado', 980, 110, 900, 't_arial12u', ARIAL(-12, 400, 'font.underline="1" ')),
    cell('summary', 'Tahoma 8', 37, 200, 900, 't_tahoma8', 'font.face="Tahoma" font.height="-8" font.weight="400" font.family="2" font.pitch="2" font.charset="0" background.mode="1" background.color="16777215"'),
    cell('summary', 'MS Sans Serif 8', 980, 200, 900, 't_mssans8', 'font.face="MS Sans Serif" font.height="-8" font.weight="400" font.family="2" font.pitch="2" font.charset="0" background.mode="1" background.color="16777215"'),
    cell('summary', 'Times New Roman 12', 37, 290, 900, 't_times12', 'font.face="Times New Roman" font.height="-12" font.weight="400" font.family="1" font.pitch="2" font.charset="0" background.mode="1" background.color="16777215"'),
    cell('summary', 'Courier New 10 tachado', 980, 290, 900, 't_courier10', 'font.face="Courier New" font.height="-10" font.weight="400" font.family="3" font.pitch="1" font.charset="0" font.strikethrough="1" background.mode="1" background.color="16777215"'),
    `text(band=summary alignment="1" text="direita" border="2" color="0" x="37" y="380" height="64" width="440" html.valueishtml="0" name=t_direita visible="1" ${ARIAL(-10)} )`,
    `text(band=summary alignment="2" text="centro" border="5" color="0" x="520" y="380" height="64" width="440" html.valueishtml="0" name=t_centro visible="1" ${ARIAL(-10)} )`,
    `text(band=summary alignment="0" text="sombra" border="1" color="0" x="1000" y="380" height="64" width="440" html.valueishtml="0" name=t_sombra visible="1" ${ARIAL(-10)} )`,
    `text(band=summary alignment="0" text="3D elevado" border="6" color="0" x="1480" y="380" height="64" width="440" html.valueishtml="0" name=t_elevado visible="1" ${ARIAL(-10)} )`,
    `text(band=footer alignment="0" text="Rodape sobre banda transparente" border="4" color="8421504" x="37" y="16" height="64" width="1200" html.valueishtml="0" name=t_rodape visible="1" ${ARIAL(-10)} )`,
    'htmltable(border="1" )',
    '',
  ],
}

export const KIT_SOURCES: readonly KitSource[] = [
  {
    file: 'val07_01_column_repetida.srd',
    lines: [
      ...header('d_val07_01_col_rep', 'Kit de validacao do laboratorio: Column repetida (sintetico)'),
      ...bands({ header: 100, summary: 0, footer: 0, detail: 120 }),
      ...table([['long', 'codigo'], ['char(10)', 'situacao']]),
      label('header', 'Codigo', 37, 20, 300, 'codigo_t'),
      label('header', 'Situacao', 400, 20, 400, 'situacao_t'),
      label('header', 'Situacao (outro objeto)', 850, 20, 500, 'situacao_1_t'),
      `column(band=detail id=1 alignment="1" tabsequence=10 border="0" color="0" x="37" y="20" height="64" width="300" format="[general]" html.valueishtml="0" name=codigo visible="1" edit.limit=0 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      `column(band=detail id=2 alignment="0" tabsequence=20 border="0" color="0" x="400" y="20" height="64" width="400" format="[general]" html.valueishtml="0" name=situacao visible="1" edit.limit=10 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      `column(band=detail id=2 alignment="2" tabsequence=30 border="0" color="0" x="850" y="20" height="64" width="300" html.valueishtml="0" name=situacao_1 visible="1" edit.limit=10 edit.case=upper edit.focusrectangle=no edit.autoselect=yes ${FONT_BOLD} ${BACK} )`,
      'htmltable(border="1" )',
      '',
    ],
  },
  {
    file: 'val07_02_compute.srd',
    lines: [
      ...header('d_val07_02_compute', 'Kit de validacao do laboratorio: Compute (sintetico)'),
      ...bands({ header: 100, summary: 100, footer: 0, detail: 100 }),
      ...table([['long', 'codigo'], ['long', 'quantidade']]),
      label('header', 'Codigo', 37, 20, 300, 'codigo_t'),
      label('header', 'Quantidade', 400, 20, 300, 'quantidade_t'),
      label('header', 'Dobro', 750, 20, 300, 'c_dobro_t'),
      `column(band=detail id=1 alignment="1" tabsequence=10 border="0" color="0" x="37" y="16" height="64" width="300" format="[general]" html.valueishtml="0" name=codigo visible="1" edit.limit=0 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      `column(band=detail id=2 alignment="1" tabsequence=20 border="0" color="0" x="400" y="16" height="64" width="300" format="[general]" html.valueishtml="0" name=quantidade visible="1" edit.limit=0 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      `compute(band=detail alignment="1" expression="quantidade * 2" border="0" color="0" x="750" y="16" height="64" width="300" format="[general]" html.valueishtml="0" name=c_dobro visible="1" ${FONT} ${BACK} )`,
      `compute(band=summary alignment="1" expression="sum(quantidade for all)" border="0" color="0" x="400" y="16" height="64" width="300" format="#,##0" html.valueishtml="0" name=c_total visible="1" ${FONT_BOLD} ${BACK} )`,
      `compute(band=summary alignment="1" expression="c_total + 1" border="0" color="0" x="750" y="16" height="64" width="300" format="#,##0" html.valueishtml="0" name=c_total_mais visible="1" ${FONT} ${BACK} )`,
      'htmltable(border="1" )',
      '',
    ],
  },
  {
    file: 'val07_03_formas.srd',
    lines: [
      ...header('d_val07_03_formas', 'Kit de validacao do laboratorio: formas geometricas (sintetico)'),
      ...bands({ header: 80, summary: 0, footer: 0, detail: 400 }),
      ...table([['long', 'codigo']]),
      label('header', 'Formas', 37, 8, 300, 'formas_t'),
      `column(band=detail id=1 alignment="1" tabsequence=10 border="0" color="0" x="37" y="16" height="64" width="300" format="[general]" html.valueishtml="0" name=codigo visible="1" edit.limit=0 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      'line(band=detail x1="37" y1="100" x2="1400" y2="100" name=l_divisa visible="1" pen.style="0" pen.width="9" pen.color="8388608" background.mode="1" background.color="16777215" )',
      'rectangle(band=detail x="37" y="140" height="200" width="300" name=r_bloco visible="1" brush.hatch="6" brush.color="12632256" pen.style="0" pen.width="5" pen.color="0" background.mode="1" background.color="16777215" )',
      'roundrectangle(band=detail ellipseheight="40" ellipsewidth="40" x="400" y="140" height="200" width="300" name=rr_moldura visible="1" brush.hatch="6" brush.color="16777215" pen.style="0" pen.width="9" pen.color="32768" background.mode="1" background.color="16777215" )',
      'ellipse(band=detail x="770" y="140" height="200" width="200" name=oval_marca visible="1" brush.hatch="6" brush.color="65535" pen.style="0" pen.width="5" pen.color="255" background.mode="1" background.color="16777215" )',
      'rectangle(band=detail x="1040" y="140" height="200" width="300" name=r_hachura visible="1" brush.hatch="3" brush.color="8421504" pen.style="2" pen.width="5" pen.color="0" background.mode="1" background.color="16777215" )',
      'htmltable(border="1" )',
      '',
    ],
  },
  {
    file: 'val07_04_bitmap.srd',
    lines: [
      ...header('d_val07_04_bitmap', 'Kit de validacao do laboratorio: Bitmap (sintetico)'),
      ...bands({ header: 200, summary: 0, footer: 0, detail: 100 }),
      ...table([['long', 'codigo']]),
      label('header', 'Imagem de teste', 37, 20, 500, 'imagem_t'),
      'bitmap(band=header filename="val07_imagem.bmp" x="600" y="8" height="180" width="180" border="0" name=p_teste visible="1" )',
      `column(band=detail id=1 alignment="1" tabsequence=10 border="0" color="0" x="37" y="16" height="64" width="300" format="[general]" html.valueishtml="0" name=codigo visible="1" edit.limit=0 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      'htmltable(border="1" )',
      '',
    ],
  },
  {
    file: 'val07_05_bandas.srd',
    lines: [
      ...header('d_val07_05_bandas', 'Kit de validacao do laboratorio: mudanca de banda (sintetico)'),
      ...bands({ header: 100, summary: 100, footer: 100, detail: 100 }),
      ...table([['long', 'codigo'], ['char(20)', 'complemento']]),
      'group(level=1 header.height=100 trailer.height=100 by=("codigo" ) header.color="536870912" trailer.color="536870912" )',
      label('header', 'Titulo no header', 37, 16, 600, 't_titulo'),
      label('header.1', 'Cabecalho do grupo', 37, 16, 600, 't_grupo'),
      `column(band=detail id=1 alignment="1" tabsequence=10 border="0" color="0" x="37" y="16" height="64" width="300" format="[general]" html.valueishtml="0" name=codigo visible="1" edit.limit=0 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      `column(band=detail id=2 alignment="0" tabsequence=20 border="0" color="0" x="400" y="16" height="64" width="600" format="[general]" html.valueishtml="0" name=complemento visible="1" edit.limit=20 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      `compute(band=trailer.1 alignment="1" expression="count(codigo for group 1)" border="0" color="0" x="37" y="16" height="64" width="300" format="[general]" html.valueishtml="0" name=c_qtd_grupo visible="1" ${FONT} ${BACK} )`,
      label('summary', 'Texto no summary', 37, 16, 600, 't_resumo'),
      'line(band=footer x1="37" y1="20" x2="1000" y2="20" name=l_rodape visible="1" pen.style="0" pen.width="5" pen.color="0" background.mode="1" background.color="16777215" )',
      'rectangle(band=header x="1100" y="8" height="80" width="200" name=r_marca visible="1" brush.hatch="6" brush.color="12632256" pen.style="0" pen.width="5" pen.color="0" background.mode="1" background.color="16777215" )',
      'htmltable(border="1" )',
      '',
    ],
  },
  {
    file: 'val07_06_combinado.srd',
    lines: [
      ...header('d_val07_06_combinado', 'Kit de validacao do laboratorio: combinado (sintetico)'),
      ...bands({ header: 200, summary: 100, footer: 80, detail: 300 }),
      ...table([['long', 'codigo'], ['char(10)', 'situacao'], ['long', 'quantidade']]),
      'group(level=1 header.height=80 trailer.height=80 by=("codigo" ) header.color="536870912" trailer.color="536870912" )',
      label('header', 'Combinado', 37, 20, 400, 't_titulo'),
      'bitmap(band=header filename="val07_imagem.bmp" x="1200" y="8" height="180" width="180" border="0" name=p_teste visible="1" )',
      label('header.1', 'Grupo', 37, 8, 300, 't_grupo'),
      `column(band=detail id=1 alignment="1" tabsequence=10 border="0" color="0" x="37" y="16" height="64" width="250" format="[general]" html.valueishtml="0" name=codigo visible="1" edit.limit=0 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      `column(band=detail id=2 alignment="0" tabsequence=20 border="0" color="0" x="320" y="16" height="64" width="300" format="[general]" html.valueishtml="0" name=situacao visible="1" edit.limit=10 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      `column(band=detail id=2 alignment="2" tabsequence=30 border="0" color="0" x="650" y="16" height="64" width="250" html.valueishtml="0" name=situacao_1 visible="1" edit.limit=10 edit.case=upper edit.focusrectangle=no edit.autoselect=yes ${FONT_BOLD} ${BACK} )`,
      `column(band=detail id=3 alignment="1" tabsequence=40 border="0" color="0" x="930" y="16" height="64" width="250" format="[general]" html.valueishtml="0" name=quantidade visible="1" edit.limit=0 edit.case=any edit.focusrectangle=no edit.autoselect=yes ${FONT} ${BACK} )`,
      `compute(band=detail alignment="1" expression="quantidade * 2" border="0" color="0" x="1210" y="16" height="64" width="250" format="[general]" html.valueishtml="0" name=c_dobro visible="1" ${FONT} ${BACK} )`,
      'line(band=detail x1="37" y1="100" x2="1460" y2="100" name=l_divisa visible="1" pen.style="0" pen.width="5" pen.color="0" background.mode="1" background.color="16777215" )',
      'rectangle(band=detail x="37" y="130" height="140" width="250" name=r_bloco visible="1" brush.hatch="6" brush.color="12632256" pen.style="0" pen.width="5" pen.color="0" background.mode="1" background.color="16777215" )',
      'roundrectangle(band=detail ellipseheight="40" ellipsewidth="40" x="320" y="130" height="140" width="300" name=rr_moldura visible="1" brush.hatch="6" brush.color="16777215" pen.style="0" pen.width="5" pen.color="32768" background.mode="1" background.color="16777215" )',
      'ellipse(band=detail x="650" y="130" height="140" width="140" name=oval_marca visible="1" brush.hatch="6" brush.color="65535" pen.style="0" pen.width="5" pen.color="255" background.mode="1" background.color="16777215" )',
      `compute(band=trailer.1 alignment="1" expression="sum(quantidade for group 1)" border="0" color="0" x="930" y="8" height="64" width="250" format="#,##0" html.valueishtml="0" name=c_total_grupo visible="1" ${FONT} ${BACK} )`,
      `compute(band=summary alignment="1" expression="sum(quantidade for all)" border="0" color="0" x="930" y="16" height="64" width="250" format="#,##0" html.valueishtml="0" name=c_total visible="1" ${FONT_BOLD} ${BACK} )`,
      label('footer', 'Rodape', 37, 8, 300, 't_rodape'),
      'htmltable(border="1" )',
      '',
    ],
  },
  CALIBRATION_SOURCE,
]

/** Texto do SRD, com CRLF, como gravado no arquivo público (antes do BOM e da codificação). */
export function kitText(source: KitSource): string {
  return source.lines.join('\r\n')
}
