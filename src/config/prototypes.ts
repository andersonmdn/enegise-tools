/**
 * Demo screen reachable only by its address. It is not a tool: it stays out of TOOLS,
 * and therefore out of the menu, the home page and the search. That is not privacy: the published
 * site includes it, and anyone with the address can open it.
 */
export const DATAWINDOW_EDITOR_PROTOTYPE = {
  name: 'Protótipo do Editor de DataWindow',
  path: '/prototypes/datawindow-editor',
}

/**
 * Validador de sintaxe SRD, acessível só pelo endereço, como o protótipo acima. O texto colado é
 * processado na memória da aba; a página em si é publicada no GitHub Pages.
 */
export const SRD_LOCAL_VALIDATOR = {
  name: 'Validador Local de SRD',
  path: '/prototypes/srd-local-check',
}

/**
 * Endereço antigo do Laboratório de SRD. Desde o Beta (2026-12-23) a página é a ferramenta
 * DataWindow Editor (Beta), em `DATAWINDOW_BETA_PATH`; este endereço só redireciona para ela.
 */
export const SRD_READER_LAB = {
  name: 'Editor de SRD (laboratório)',
  path: '/prototypes/srd-reader-lab',
}

/** Rota da ferramenta DataWindow Editor (Beta) em `TOOLS` (`/tools/<id>`). */
export const DATAWINDOW_BETA_PATH = '/tools/datawindow-beta'

/**
 * Kit de validação da etapa 7 do laboratório: só links para SRDs sintéticos publicados em
 * `public/validation/datawindow/`. Acessível só pelo endereço; não recebe arquivos.
 */
export const SRD_VALIDATION_KIT = {
  name: 'Kit de validação do Laboratório de SRD',
  path: '/prototypes/srd-validation-kit',
}
