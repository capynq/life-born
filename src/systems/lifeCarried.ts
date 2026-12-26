import { LAND_RUNG } from '../surface/lifeGate'
import type { LifeSlot } from './life'

/* Life the pilot's boots brought from an older universe (an act's seed): LifeSlot.carried. */
export function uncarried(entry: LifeSlot): LifeSlot {
  const next = { ...entry }
  delete next.carried
  return next
}

/* The boots on a world with surface life or none yet: carried from now on; a bare world has microbes, and life that was there goes on from as far as it had come. It takes nothing over from land life or higher (null, as under ice and on a dead world); a world already carrying it stays as it is. */
export function seedLife(entry: LifeSlot): LifeSlot | null {
  if (entry.mode !== 1 || entry.rung >= LAND_RUNG) {
    return null
  }
  if (entry.rung > 0) {
    return entry.carried === true ? entry : { ...entry, tries: entry.tries + 1, carried: true }
  }
  return { ...entry, rung: 1, banked: 0, tries: entry.tries + 1, carried: true }
}
