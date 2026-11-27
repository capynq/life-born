import { ERA, NO_CITY, NONE, SALT, WORLD } from './config'
import { aliveCount, canFound, capitalHops, checkCapitals, foundCountry, setOwner } from './countries'
import type { Land } from './land'
import { cityById, draw } from './state'
import type { CivVars, WorldState } from './types'

const unrest = new Float64Array(WORLD.regions)
const restless = new Int32Array(WORLD.countryIds)
const hopsOf: (Uint8Array | null)[] = new Array<Uint8Array | null>(WORLD.countryIds).fill(null)
const UNREST_LINE = 1.5

/* The count K pulls toward (design 4.3, the mock's curve): 1 + (1 - K)^1.15 x 11 plus the era's bias, within 1 to 12. */
export function targetCount(K: number, era: number): number {
  const bias = era <= ERA.villages ? 2 : era >= ERA.space ? -1 : 0
  return Math.min(12, Math.max(1, Math.round(1 + Math.pow(1 - K, 1.15) * 11) + bias))
}

/* Unrest per region owned by a living country: hops from the capital over the era's reach, a foreign culture and devastation. One pass over the regions, each read against its owner. */
function fillUnrest(s: WorldState, land: Land, era: number): void {
  unrest.fill(0)
  const reach = Math.max(1, WORLD.reach[era])
  for (const c of s.countries) {
    hopsOf[c.id] = c.ended < 0 ? capitalHops(s, land, c, era) : null
  }
  const owner = s.owner
  for (const r of land.habList) {
    const o = owner[r]
    if (o === NONE || s.countries[o].ended >= 0) {
      continue
    }
    const hops = hopsOf[o]
    const far = hops === null ? 2 : Math.min(3, hops[r] / reach)
    const line = s.member[r]
    unrest[r] = far + (s.culture[r] !== o || (line !== NONE && line !== o) ? 1 : 0) + s.devast[r]
  }
}

/* Breakaways (design 4.3): at 0.4 per century x (1 - K) x (T + 0.2) x max(0, N* - N + 1), the country with the most restless regions loses them; the new country takes the largest city among them as capital and revives the old culture's name when it can. */
export function maybeBreakaway(s: WorldState, land: Land, v: CivVars, dt: number, year: number): void {
  const n = aliveCount(s)
  const short = targetCount(v.K, v.era) - n + 1
  if (dt <= 0 || short <= 0 || !canFound(s) || v.era < ERA.villages || v.era > ERA.space) {
    return
  }
  const rate = (0.4 / 100) * (1 - v.K) * (v.T + 0.2) * short
  if (draw(s, 1, year, SALT.breakaway) >= 1 - Math.exp(-rate * dt)) {
    return
  }
  secede(s, land, v.era, year)
}

/* The country with the most restless regions loses them (a foreign culture or union member line, far from the capital, devastated): the rebels take the largest town among them as capital and revive the old name when they can. Returns the rebel country's id, or -1. */
export function secede(s: WorldState, land: Land, era: number, year: number): number {
  if (!canFound(s)) {
    return -1
  }
  fillUnrest(s, land, era)
  restless.fill(0)
  for (const r of land.habList) {
    if (unrest[r] >= UNREST_LINE && s.owner[r] !== NONE) {
      restless[s.owner[r]]++
    }
  }
  let worst = -1
  let worstCount = 0
  for (const c of s.countries) {
    if (c.ended >= 0 || c.regions < 3) {
      continue
    }
    const count = restless[c.id]
    if (count > worstCount) {
      worst = c.id
      worstCount = count
    }
  }
  if (worst < 0) {
    return -1
  }
  const parent = s.countries[worst]
  const capital = cityById(s, parent.capital)?.region ?? -1
  let seat = -1
  let seatSize = -1
  for (const r of land.habList) {
    if (s.owner[r] === worst && unrest[r] >= UNREST_LINE && r !== capital && s.city[r] !== NO_CITY) {
      const size = cityById(s, s.city[r])?.size ?? 0
      if (size > seatSize) {
        seat = r
        seatSize = size
      }
    }
  }
  if (seat < 0) {
    return -1
  }
  const line = s.member[seat] !== NONE && s.member[seat] !== worst ? s.member[seat] : s.culture[seat]
  const root = line !== NONE && line !== worst && s.countries[line].ended >= 0 ? s.countries[line].root : -1
  const culture = s.culture[seat]
  const rebel = foundCountry(s, seat, s.city[seat], year, worst, root)
  for (const r of land.habList) {
    if (r !== seat && s.owner[r] === worst && unrest[r] >= UNREST_LINE && r !== capital && (s.culture[r] === culture || (line !== NONE && s.member[r] === line) || unrest[r] >= UNREST_LINE + 0.5)) {
      setOwner(s, r, rebel.id)
    }
  }
  checkCapitals(s, year)
  return rebel.id
}
