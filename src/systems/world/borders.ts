import { NONE, WORLD } from './config'
import type { Land } from './land'
import type { WorldState } from './types'

/* Who borders whom: shared by the wars (which pair fights) and the unions (which pair joins). The buffers are scratch, reused by the next call. */
export const SLOTS = WORLD.countriesAlive
export const pairLen = new Float64Array(SLOTS * SLOTS)
export const ids = new Int16Array(SLOTS)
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

/* Bumped by every write to an owner or to the set of living countries (countries.ts), so a second borders() call in the same tick with nothing changed reuses the first (a speed-up only; the stamp is outside the state). */
let stamp = 0
const last = { s: null as WorldState | null, land: null as Land | null, era: -1, stamp: -1, n: 0 }

export function touched(): void {
  stamp++
}

/* Border length between every pair of living countries (slot i < slot j by id in pairLen[i x SLOTS + j]), over land edges and sea links in the era's reach; returns the number of slots, whose country ids are in `ids`. */
export function borders(s: WorldState, land: Land, era: number): number {
  if (last.s === s && last.land === land && last.era === era && last.stamp === stamp) {
    return last.n
  }
  last.n = measure(s, land, era)
  last.s = s
  last.land = land
  last.era = era
  last.stamp = stamp
  return last.n
}

function measure(s: WorldState, land: Land, era: number): number {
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
  const list = land.habList
  for (let i = 0; i < list.length; i++) {
    const r = list[i]
    const a = owner[r]
    if (a === NONE) {
      continue
    }
    const sa = slotOf[a]
    if (sa < 0) {
      continue
    }
    for (let e = land.eStart[r]; e < land.eStart[r + 1]; e++) {
      const b = owner[land.eTo[e]]
      if (b !== NONE && b > a && slotOf[b] >= 0) {
        pairLen[sa * SLOTS + slotOf[b]] += land.eLen[e]
      }
    }
    for (let e = land.sStart[r]; e < land.sStart[r + 1]; e++) {
      const b = owner[land.sTo[e]]
      if (b !== NONE && b > a && land.sDist[e] <= sea && slotOf[b] >= 0) {
        pairLen[sa * SLOTS + slotOf[b]] += 1
      }
    }
  }
  return n
}
