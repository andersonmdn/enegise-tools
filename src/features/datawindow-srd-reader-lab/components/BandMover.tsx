import { useId } from 'react'

interface BandMoverProps {
  /** Bandas desenhadas, na ordem do desenho. */
  bands: readonly { readonly id: string; readonly label: string }[]
  /** Banda comum da seleção; `null` quando os controles estão em bandas diferentes. */
  current: string | null
  /** Por que a seleção não pode mudar de banda, ou `null`. */
  problem: string | null
  count: number
  onMove: (bandId: string) => void
}

/**
 * Mudar controles de banda (etapa 7). Grava só `band` e a posição relativa à banda nova, numa
 * operação de Undo; nome, identidade, campo de dados e demais atributos continuam os mesmos.
 * Também é possível arrastar no desenho e soltar em outra banda.
 */
export function BandMover({ bands, current, problem, count, onMove }: BandMoverProps) {
  const id = useId()
  const hintId = useId()
  return (
    <div className="border-b px-4 py-2" data-testid="band-mover">
      <div className="flex items-center gap-2">
        <label htmlFor={id} className="shrink-0 text-xs font-medium text-ink-muted">
          Banda
        </label>
        <select
          id={id}
          value={current ?? ''}
          disabled={problem !== null}
          aria-describedby={hintId}
          onChange={(event) => event.target.value && onMove(event.target.value)}
          className="focus-ring min-w-0 flex-1 rounded border border-line bg-surface px-1.5 py-1 text-sm text-ink disabled:opacity-60"
        >
          {current === null && <option value="">Bandas diferentes</option>}
          {bands.map((band) => (
            <option key={band.id} value={band.id}>
              {band.label}
            </option>
          ))}
        </select>
      </div>
      <p id={hintId} className="mt-1 text-[11px] text-ink-faint">
        {problem
          ? `Mudar de banda indisponível: ${problem}.`
          : `${count === 1 ? 'Escolher outra banda muda o controle' : `Escolher outra banda muda os ${count} controles`} de banda, mantendo a posição dentro dela; também é possível arrastar no desenho até outra banda.`}
      </p>
    </div>
  )
}
