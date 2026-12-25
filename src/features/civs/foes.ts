import { isLive } from '../../systems/civ/world'
import type { CivWorld } from '../../systems/civ/types'
import { WAR_YEARS } from './types'

/* Who last took a star from whom by force, the only war two peoples have in the model. For the frame only and not saved: a loaded universe knows of none until the next one is taken. */
const taken = new WeakMap<CivWorld, Map<number, { foe: number; year: number }>>()

export function noteTaken(w: CivWorld, loser: number, taker: number, year: number): void {
  const map = taken.get(w) ?? new Map<number, { foe: number; year: number }>()
  map.set(loser, { foe: taker, year }).set(taker, { foe: loser, year })
  taken.set(w, map)
}

/* The people they are at war with now, -1 for none. */
export function foeOf(w: CivWorld, civId: number): number {
  const last = taken.get(w)?.get(civId)
  return last !== undefined && w.civYear - last.year < WAR_YEARS && isLive(w.civs[last.foe]) ? last.foe : -1
}
