import { LAND_RUNG } from '../../surface/lifeGate'
import { ACT_COLUMNS, ACT_KINDS, ACT_WHY, SEED_REACH } from './acts.constants'

export type ActKind = (typeof ACT_KINDS)[number]
export type ActWhy = (typeof ACT_WHY)[number]

export interface Act {
  seq: number
  year: number
  sysId: number
  slot: number
  cell: number
  kind: ActKind
  strength: number
  took: boolean
}

export interface ActRecord extends Act {
  why: ActWhy
  /* The host's body id when the act was applied. */
  hostId: number
}

export interface ActRow extends Act {
  why: ActWhy
  /* The rung its life stands on there now, 0 when that has died out or the act never took. */
  rung: number
}

export const kindCode = (kind: ActKind): number => ACT_KINDS.indexOf(kind)

export const actTook = (why: ActWhy): boolean => why === 'took' || why === 'replaced'

/* The sim's own rule for a seed, from a slot's mode (0 nothing, 1 surface, 2 under ice), its rung, whether a people holds it and whether the boots' life is already there. */
export function seedWhy(mode: number, rung: number, peopled: boolean, carried = false): ActWhy {
  if (peopled) {
    return 'people'
  }
  if (mode !== 1) {
    return mode === 2 ? 'ice' : 'dead'
  }
  if (carried && rung > 0) {
    return 'carried'
  }
  if (rung >= LAND_RUNG) {
    return 'higher'
  }
  return rung > 0 ? 'replaced' : 'took'
}

export function seedReach(rung: number): number {
  return rung >= LAND_RUNG ? Math.PI : (SEED_REACH[Math.max(0, Math.floor(rung))] ?? 0)
}

export function actRowsOf(rows: ArrayLike<number> | undefined): ActRow[] {
  const out: ActRow[] = []
  if (rows === undefined) {
    return out
  }
  for (let k = 0; k + ACT_COLUMNS <= rows.length; k += ACT_COLUMNS) {
    out.push({
      seq: rows[k],
      year: rows[k + 1],
      sysId: rows[k + 2],
      slot: rows[k + 3],
      cell: rows[k + 4],
      kind: ACT_KINDS[rows[k + 5]],
      strength: rows[k + 6],
      took: rows[k + 7] !== 0,
      why: ACT_WHY[rows[k + 8]],
      rung: rows[k + 9],
    })
  }
  return out
}
