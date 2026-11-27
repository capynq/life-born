import { BLIGHT, LOG, NO_CITY, PURPOSE, RUIN, SALT, WORLD } from './config'
import { ruin } from './cities'
import { peopleOf, totalOf } from './growth'
import type { Land } from './land'
import { routesOf } from './routes'
import { addLog, cityById, draw } from './state'
import type { Blight, CivVars, WorldState } from './types'

const fresh = new Int16Array(WORLD.regions)

/* Where a plague lands first (design 4.8): the largest port, else the largest coastal town, else the largest town; -1 with no town. */
function originOf(s: WorldState, land: Land): number {
  let best = -1
  let bestScore = -1
  for (const city of s.cities) {
    if (city.diedAt >= 0) {
      continue
    }
    const score = city.size * (city.purpose === PURPOSE.port ? 4 : land.coast[city.region] > 0 ? 2 : 1)
    if (score > bestScore) {
      bestScore = score
      best = city.region
    }
  }
  return best
}

/* People the blights may still take this tick: what the world holds above the civ's total, so a blight lands the cover hit on places and never takes more (design 1.3). */
export function excessOf(s: WorldState, land: Land, v: CivVars): number {
  return Math.max(0, peopleOf(s, land) - totalOf(land, v))
}

/* Plague reaches a region: it kills 10 to 25% there while the world holds more than the civ's total, and a small sick town may die. Returns the people it took. */
function strike(s: WorldState, r: number, year: number, room: number, urban: number): number {
  s.cache.harmDirty = true
  s.sickAt[r] = year
  const k = WORLD.plagueKill[0] + (WORLD.plagueKill[1] - WORLD.plagueKill[0]) * draw(s, r, year, SALT.plagueKill)
  const loss = Math.min(s.pop[r] * k, room)
  s.pop[r] -= loss
  const id = s.city[r]
  if (id !== NO_CITY && s.pop[r] * urban < WORLD.plagueTown && draw(s, r, year, SALT.plagueKill + 1) < WORLD.plagueDeath) {
    const city = cityById(s, id)
    if (city !== undefined) {
      ruin(s, city, year, RUIN.plague)
    }
  }
  return loss
}

/* The civ's plague pattern starts (design 4.8): a new outbreak at the largest port, running to the pattern's end. */
export function startPlague(s: WorldState, land: Land, v: CivVars, year: number, end: number): void {
  const origin = originOf(s, land)
  if (origin < 0) {
    return
  }
  s.cache.harmDirty = true
  s.sickAt.fill(-1)
  s.blights = s.blights.filter((b) => b.kind !== BLIGHT.plague)
  s.blights.push({ kind: BLIGHT.plague, start: year, end, origin, met: 0 })
  strike(s, origin, year, excessOf(s, land, v), WORLD.urban[v.era])
  addLog(s, year, LOG.plague, -1, -1, origin)
}

/* One tick of a running plague: every sick town passes it one route hop on, with chance plagueHop per blight tick; the sick recover after sickYears. Hops are chosen on the routes as they stood before the tick, so the order of regions never matters. */
export function spreadPlague(s: WorldState, land: Land, b: Blight, v: CivVars, from: number, year: number): void {
  const dt = Math.min(year, b.end) - Math.max(from, b.start)
  if (dt > 0) {
    const chance = 1 - Math.pow(1 - WORLD.plagueHop, dt / WORLD.blightTick)
    const routes = routesOf(s, land, v.era)
    const sick = s.sickAt
    let n = 0
    for (const r of land.habList) {
      if (sick[r] < b.start || year - sick[r] >= WORLD.sickYears || sick[r] === year) {
        continue
      }
      for (let e = routes.start[r]; e < routes.start[r + 1]; e++) {
        const t = routes.to[e]
        if (sick[t] < b.start && draw(s, r * 256 + t, year, SALT.plague) < chance) {
          fresh[n++] = t
        }
      }
    }
    let room = excessOf(s, land, v)
    for (let i = 0; i < n; i++) {
      if (sick[fresh[i]] < b.start) {
        room -= strike(s, fresh[i], year, room, WORLD.urban[v.era])
      }
    }
    b.met = room <= 0 ? 1 : b.met
  }
  if (year >= b.end) {
    let struck = 0
    for (const r of land.habList) {
      struck += s.sickAt[r] >= b.start ? 1 : 0
    }
    addLog(s, year, LOG.plagueEnded, struck, -1, b.origin)
  }
}
