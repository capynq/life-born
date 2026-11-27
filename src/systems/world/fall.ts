import { LOG, NO_CITY, NONE, RUIN, SALT, SNAP, WORLD } from './config'
import { ruin } from './cities'
import { aliveCount, canFound, checkCapitals, endCountry, foundCountry, nearCapital, newCountry, setOwner } from './countries'
import { targetCount } from './politics'
import { hopsFrom, type Land } from './land'
import { takeSnapshot } from './snapshot'
import { addLog, cityById, draw, inDark } from './state'
import type { City, Country, CivVars, WorldState } from './types'

function between(s: WorldState, range: readonly [number, number], entity: number, year: number, salt: number): number {
  return range[0] + (range[1] - range[0]) * draw(s, entity, year, salt)
}

/* The live towns in a keyed order: the first k of it are the ones a disaster takes. */
function ranked(s: WorldState, list: readonly City[], year: number, salt: number): City[] {
  return list
    .map((city) => ({ city, key: draw(s, city.id, year, salt) }))
    .sort((a, b) => a.key - b.key || a.city.id - b.city.id)
    .map((x) => x.city)
}

/* The Fall (design 4.8, the filter's failure): the picture before it is kept; 60 to 80% of the towns become ruins of their era; every country ends and the borders dissolve; wars, plagues and famines stop. What survives are scattered towns among the ruins, from which small countries rise again (maybeRise). */
export function theFall(s: WorldState, land: Land, year: number): void {
  takeSnapshot(s, land, SNAP.fall, year)
  const live = s.cities.filter((c) => c.diedAt < 0)
  const share = between(s, WORLD.fallRuin, 0, year, SALT.fall)
  const lost = Math.round(share * live.length)
  for (const city of ranked(s, live, year, SALT.fall + 1).slice(0, lost)) {
    ruin(s, city, year, RUIN.fall)
  }
  let ended = 0
  for (const c of s.countries) {
    if (c.ended < 0) {
      endCountry(s, c, year, LOG.fall)
      ended++
    }
  }
  for (const r of land.habList) {
    if (s.owner[r] !== NONE) {
      setOwner(s, r, NONE)
    }
  }
  s.wars = []
  s.blights = []
  s.fallAt = year
  addLog(s, year, LOG.fall, lost, ended)
}

/* Recovery (design 4.8): while fewer countries live than K pulls toward (N*), one country at a time rises from a surviving town on unowned land beyond every capital's reach, with an e-fold of riseYears by era for the world, the town picked by a keyed draw, under its culture's old name when that country is gone. So the shattered world fills back to N* over centuries, and the rest of the land is claimed. */
export function maybeRise(s: WorldState, land: Land, v: CivVars, dt: number, year: number): void {
  const chance = 1 - Math.exp(-dt / WORLD.riseYears[v.era])
  if (dt <= 0 || chance < 1e-6 || inDark(s, year) || aliveCount(s) >= targetCount(v.K, v.era) || !canFound(s)) {
    return
  }
  if (draw(s, 6, year, SALT.rise) >= chance) {
    return
  }
  let best = -1
  let bestDraw = 2
  for (const r of land.habList) {
    if (s.city[r] === NO_CITY || s.owner[r] !== NONE) {
      continue
    }
    const u = draw(s, r, year, SALT.rise + 1)
    if (u < bestDraw && !nearCapital(s, land, r, v.era)) {
      best = r
      bestDraw = u
    }
  }
  if (best < 0) {
    return
  }
  const culture = s.culture[best]
  const root = culture !== NONE && s.countries[culture].ended >= 0 ? s.countries[culture].root : -1
  const c = newCountry(s, s.city[best], year, -1, root)
  setOwner(s, best, c.id)
  addLog(s, year, LOG.rise, c.id, -1, best)
}

function largest(s: WorldState): Country | undefined {
  let best: Country | undefined
  for (const c of s.countries) {
    if (c.ended < 0 && c.regions >= 2 && (best === undefined || c.regions > best.regions)) {
      best = c
    }
  }
  return best
}

/* Boom, then collapse (design 4.8, 4.3): the largest country shatters into 2 to 5 parts along its culture lines (its capital keeps its own culture; with too few cultures the far regions split off by distance), and 20 to 40% of its towns lose half their people. */
export function collapse(s: WorldState, land: Land, era: number, year: number): void {
  const c = largest(s)
  if (c === undefined) {
    return
  }
  const towns = s.cities.filter((city) => city.diedAt < 0 && s.owner[city.region] === c.id)
  const hit = Math.round(between(s, WORLD.collapseHit, 1, year, SALT.collapse) * towns.length)
  for (const city of ranked(s, towns, year, SALT.collapse + 1).slice(0, hit)) {
    s.pop[city.region] *= 0.5
  }
  const span = WORLD.collapseParts[1] - WORLD.collapseParts[0] + 1
  const parts = WORLD.collapseParts[0] + Math.floor(draw(s, 2, year, SALT.collapse) * span)
  const seatCity = cityById(s, c.capital)
  const seat = seatCity === undefined ? -1 : seatCity.region
  const home = seat < 0 ? NONE : s.culture[seat]
  const held = land.habList.filter((r) => s.owner[r] === c.id)
  const groups = new Map<number, number[]>()
  for (const r of held) {
    if (s.culture[r] !== home && s.culture[r] !== NONE) {
      const g = groups.get(s.culture[r]) ?? []
      g.push(r)
      groups.set(s.culture[r], g)
    }
  }
  let pieces = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || a[0] - b[0]).slice(0, parts - 1)
  if (pieces.length === 0 && seat >= 0 && held.length >= 2) {
    const hops = hopsFrom(land, seat, WORLD.seaReach[era])
    const far = held.filter((r) => r !== seat).sort((a, b) => hops[b] - hops[a] || a - b)
    pieces = [[NONE, far.slice(0, Math.max(1, Math.floor(held.length * 0.4)))]]
  }
  let made = 0
  for (const [culture, regions] of pieces) {
    if (!canFound(s)) {
      break
    }
    const first = regions.reduce((best, r) => ((cityById(s, s.city[r])?.size ?? -1) > (cityById(s, s.city[best])?.size ?? -1) ? r : best), regions[0])
    const root = culture !== NONE && s.countries[culture].ended >= 0 ? s.countries[culture].root : -1
    const part = foundCountry(s, first, s.city[first] === NO_CITY ? -1 : s.city[first], year, c.id, root)
    for (const r of regions) {
      if (r !== first) {
        setOwner(s, r, part.id)
      }
    }
    made++
  }
  checkCapitals(s, year)
  addLog(s, year, LOG.collapse, c.id, made, seat)
}
