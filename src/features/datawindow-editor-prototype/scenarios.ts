import { DEMO_CADASTRO } from './demo-cadastro'
import { DEMO_CONTROLES } from './demo-controles'
import { DEMO_DOCUMENT } from './demo-document'
import { DEMO_ESTOQUE } from './demo-estoque'
import { DEMO_FREEFORM } from './demo-freeform'
import { DEMO_VENDAS } from './demo-vendas'
import type { DemoDocument } from './model'

/** Catalog of fictitious scenarios, in the order shown to the user. The first one opens by default. */
export const SCENARIOS: readonly DemoDocument[] = [
  DEMO_DOCUMENT,
  DEMO_ESTOQUE,
  DEMO_FREEFORM,
  DEMO_CADASTRO,
  DEMO_VENDAS,
  DEMO_CONTROLES,
]
