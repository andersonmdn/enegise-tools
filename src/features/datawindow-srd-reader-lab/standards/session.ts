import { NO_DECISIONS, type Decisions } from './analyze'
import { DEMO_PROFILE, type StandardsProfile } from './profile'

/**
 * Estado dos Padrões no documento aberto: perfil, informações do usuário e constatações ignoradas.
 * Fica só na memória da aba (estado React); fechar ou trocar o arquivo o descarta.
 */
export interface StandardsState {
  readonly profile: StandardsProfile
  readonly decisions: Decisions
  /** Constatações ignoradas pelo usuário (`Finding.id`). */
  readonly ignored: ReadonlySet<string>
}

export const INITIAL_STANDARDS: StandardsState = { profile: DEMO_PROFILE, decisions: NO_DECISIONS, ignored: new Set() }
