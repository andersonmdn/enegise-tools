/**
 * Identificação do build, preenchida pelo Vite no momento da compilação (`define` em
 * `vite.config.ts`). Identifica o código em execução; não comprova que o deploy terminou.
 */

declare const __BUILD_COMMIT__: string | null
declare const __BUILD_TIME__: string
declare const __BUILD_CI__: boolean
declare const __BUILD_DIRTY__: boolean

export type BuildOrigin = 'dev' | 'ci' | 'local-build'

export interface BuildInfo {
  /** Commit curto (7 caracteres) do código compilado; `null` quando não foi possível obter. */
  readonly commit: string | null
  /** Data e hora da compilação, ISO 8601 (UTC); vazio quando não informada. */
  readonly builtAt: string
  /**
   * `dev`: servidor de desenvolvimento; `ci`: compilado pelo GitHub Actions (deploy ou CI);
   * `local-build`: build de produção feito fora do GitHub Actions.
   */
  readonly origin: BuildOrigin
  /** Compilado com alterações locais não commitadas: o commit não descreve todo o código. */
  readonly dirty: boolean
}

function originOf(dev: boolean, ci: boolean): BuildOrigin {
  if (dev) return 'dev'
  return ci ? 'ci' : 'local-build'
}

export const BUILD_INFO: BuildInfo = {
  commit: typeof __BUILD_COMMIT__ === 'string' ? __BUILD_COMMIT__ : null,
  builtAt: typeof __BUILD_TIME__ === 'string' ? __BUILD_TIME__ : '',
  origin: originOf(import.meta.env.DEV, typeof __BUILD_CI__ === 'boolean' && __BUILD_CI__),
  dirty: typeof __BUILD_DIRTY__ === 'boolean' && __BUILD_DIRTY__,
}
