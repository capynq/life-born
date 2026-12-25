import { LAND_RUNG } from '../surface/lifeGate'
import type { LifeSlot } from './life'

/* Life the pilot's boots brought from an older universe (an act's seed): LifeSlot.carried. */
export function uncarried(entry: LifeSlot): LifeSlot {
  const next = { ...entry }
  delete next.carried
  return next
}

/* The boots on a world with surface life or none yet: microbes now, carried. It takes nothing over from land life or higher (null, as under ice and on a dead world); a world already carrying it stays as it is. */
export function seedLife(entry: LifeSlot): LifeSlot | null {
  if (entry.mode !== 1 || entry.rung >= LAND_RUNG) {
    return null
  }
  return entry.carried === true && entry.rung > 0 ? entry : { ...entry, rung: 1, banked: 0, tries: entry.tries + 1, carried: true }
}
