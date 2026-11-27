import { NONE, WORLD } from './config'
import type { WorldCache } from './cache'
import type { Land } from './land'
import type { WorldState } from './types'

/* Who borders whom: shared by the wars (which pair fights) and the unions (which pair joins). The result lives in the world's own cache (cache.ts), so worlds ticked in turn keep theirs. */
export const SLOTS = WORLD.countriesAlive
const slotOf = new Int16Array(WORLD.countryIds).fill(-1)

export function atWar(s: WorldState, a: number, b: number): boolean {
  for (const w of s.wars) {
    if ((w.a === a && w.b === b) || (w.a === b && w.b === a)) {
      return true
    }
  }
  return false
}

export function busy(s: WorldState, id: number): boolean {
  for (const w of s.wars) {
    if (w.a === id || w.b === id) {
      return true
    }
  }
  return false
}

/* Called by every write to an owner or to the set of living countries (countries.ts), so a second borders() call with nothing changed reuses the first (a speed-up only; the stamp is in the world's cache, outside the state). */
export function touched(s: WorldState): void {
  s.cache.stamp++
}

/* Border length between every pair of living countries (slot i < slot j by id in pairLen[i x SLOTS + j]), over land edges and sea links in the era's reach. Returns the world's cache: `bordersN` slots, whose country ids are in `ids`. */
export function borders(s: WorldState, land: Land, era: number): WorldCache {
  const c = s.cache
  if (c.bordersLand !== land || c.bordersEra !== era || c.bordersStamp !== c.stamp) {
    c.bordersN = measure(s, land, era, c.pairLen, c.ids)
    c.bordersLand = land
    c.bordersEra = era
    c.bordersStamp = c.stamp
  }
  return c
}

function measure(s: WorldState, land: Land, era: number, pairLen: Float64Array, ids: Int16Array): number {
  slotOf.fill(-1)
  let n = 0
  for (const c of s.countries) {
    if (c.ended < 0 && n < SLOTS) {
      slotOf[c.id] = n
      ids[n++] = c.id
    }
  }
  pairLen.fill(0)
  const sea = WORLD.seaReach[era]
  const owner = s.owner
  /* Every edge once: the lengths are whole numbers, so the sums do not depend on the order they are added in. */
  const { uA, uB, uLen, vA, vB, vDist } = land
  for (let i = 0; i < uA.length; i++) {
    const a = owner[uA[i]]
    const b = owner[uB[i]]
    if (a === b || a === NONE || b === NONE) {
      continue
    }
    const sa = slotOf[a]
    const sb = slotOf[b]
    if (sa >= 0 && sb >= 0) {
      pairLen[a < b ? sa * SLOTS + sb : sb * SLOTS + sa] += uLen[i]
    }
  }
  for (let i = 0; i < vA.length; i++) {
    const a = owner[vA[i]]
    const b = owner[vB[i]]
    if (a === b || a === NONE || b === NONE || vDist[i] > sea) {
      continue
    }
    const sa = slotOf[a]
    const sb = slotOf[b]
    if (sa >= 0 && sb >= 0) {
      pairLen[a < b ? sa * SLOTS + sb : sb * SLOTS + sa] += 1
    }
  }
  return n
}
