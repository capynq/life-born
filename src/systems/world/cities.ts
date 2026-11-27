import { ERA, LOG, NO_CITY, NONE, PURPOSE, PURPOSE_COUNT, RUIN, SALT, WORLD } from './config'
import { canFound, capitalHops, foundCountry } from './countries'
import type { Land } from './land'
import { addLog, draw } from './state'
import type { City, CivVars, WorldState } from './types'

const weights = new Float64Array(PURPOSE_COUNT)
const SPACE_LAT = (25 * Math.PI) / 180

function purposeWeights(land: Land, r: number, era: number, K: number, aggr: number, spaceports: number): Float64Array {
  const river = Math.min(1, 4 * land.river[r])
  weights.fill(0)
  weights[PURPOSE.farming] = land.fert[r] * (1 + river) * 2 * (era >= ERA.industrial ? 0.25 : 1)
  weights[PURPOSE.port] = (land.coast[r] + land.harbour[r]) * 1.5 * (1 + river)
  weights[PURPOSE.mining] = era >= ERA.kingdoms ? land.ore[r] * (era === ERA.industrial ? 3 : 2) : 0
  weights[PURPOSE.holy] = land.sacred[r] * 3 + 0.05
  weights[PURPOSE.fortress] = era >= ERA.kingdoms && era <= ERA.industrial ? (land.defence[r] - 1) * 0.8 : 0
  weights[PURPOSE.industry] = era >= ERA.industrial ? land.ore[r] + river + land.coast[r] : 0
  weights[PURPOSE.science] = era >= ERA.industrial ? K * (1 - aggr) * (era >= ERA.space ? 0.9 : 0.6) : 0
  const lat = Math.abs(land.lat[r])
  weights[PURPOSE.spaceport] = era >= ERA.space && lat < SPACE_LAT && spaceports === 0 ? 2.5 * (1 - lat / SPACE_LAT) * (0.3 + land.coast[r]) : 0
  return weights
}

function bestPurpose(w: Float64Array, noise: (k: number) => number): number {
  let best: number = PURPOSE.farming
  let bestV = -1
  for (let k = 1; k < PURPOSE_COUNT; k++) {
    const v = w[k] * noise(k)
    if (v > bestV) {
      bestV = v
      best = k
    }
  }
  return best
}

function spaceportsOf(s: WorldState, country: number): number {
  let n = 0
  for (const c of s.cities) {
    n += c.diedAt < 0 && c.country === country && c.purpose === PURPOSE.spaceport ? 1 : 0
  }
  return n
}

function pickPurpose(s: WorldState, land: Land, city: City, v: CivVars, year: number): number {
  const country = city.country === NONE ? undefined : s.countries[city.country]
  const w = purposeWeights(land, city.region, v.era, v.K, country?.aggr ?? 0.5, country === undefined ? 1 : spaceportsOf(s, country.id))
  return bestPurpose(w, (k) => 0.85 + 0.3 * draw(s, city.id * 16 + k, year, SALT.city))
}

export function ruin(s: WorldState, city: City, year: number, cause: number): void {
  city.diedAt = year
  city.cause = cause
  s.city[city.region] = NO_CITY
}

/* Ruins past ruinsKept go, oldest first. */
function trimRuins(s: WorldState): void {
  let ruins = 0
  for (const c of s.cities) {
    ruins += c.diedAt >= 0 ? 1 : 0
  }
  if (ruins <= WORLD.ruinsKept) {
    return
  }
  const order = s.cities.filter((c) => c.diedAt >= 0).sort((a, b) => a.diedAt - b.diedAt || a.id - b.id)
  const drop = new Set(order.slice(0, ruins - WORLD.ruinsKept).map((c) => c.id))
  s.cities = s.cities.filter((c) => !drop.has(c.id))
}

function lastRuinAt(s: WorldState, r: number): number {
  let id = -1
  for (const c of s.cities) {
    if (c.region === r && c.diedAt >= 0) {
      id = c.id
    }
  }
  return id
}

function newCity(s: WorldState, land: Land, r: number, v: CivVars, year: number): City {
  const city: City = {
    id: s.nextCity++,
    region: r,
    founded: year,
    diedAt: -1,
    country: s.owner[r],
    purpose: PURPOSE.farming,
    origin: PURPOSE.farming,
    size: 0,
    peak: 0,
    eraFounded: v.era,
    eraNow: v.era,
    cause: RUIN.none,
    low: 0,
    builtOver: lastRuinAt(s, r),
  }
  s.cities.push(city)
  s.city[r] = city.id
  if (s.peakCities === 0) {
    addLog(s, year, LOG.firstCity, city.id, -1, r)
  }
  if (s.owner[r] === NONE && !nearCapital(s, land, r, v.era) && canFound(s)) {
    foundCountry(s, r, city.id, year)
    city.country = s.owner[r]
    city.purpose = PURPOSE.capital
  } else {
    city.purpose = pickPurpose(s, land, city, v, year)
  }
  city.origin = city.purpose
  return city
}

function nearCapital(s: WorldState, land: Land, r: number, era: number): boolean {
  for (const c of s.countries) {
    if (c.ended < 0) {
      const hops = capitalHops(s, land, c, era)
      if (hops !== null && hops[r] <= WORLD.reach[era]) {
        return true
      }
    }
  }
  return false
}

/* Cities (design 4.5): deaths, then foundings in region order, then sizes; purposes re-pick at an era change with hysteresis. No new city after the leap. */
export function updateCities(s: WorldState, land: Land, v: CivVars, eraChanged: boolean, year: number): void {
  const people = s.pop
  const settled = s.settled
  const devast = s.devast
  const list = land.habList
  let pop = 0
  let area = 0
  for (let i = 0; i < list.length; i++) {
    const r = list[i]
    if (settled[r] >= 2) {
      pop += people[r]
      area += land.area[r]
    }
  }
  const density = area > 0 ? pop / area : 0
  const dieAt = WORLD.cityDie * WORLD.cityFound * density
  const dieMin = WORLD.cityDie * WORLD.cityMin
  const urban = WORLD.urban[v.era]
  const cities = s.cities
  let live = 0
  for (let i = 0; i < cities.length; i++) {
    const city = cities[i]
    if (city.diedAt >= 0) {
      continue
    }
    const r = city.region
    if (devast[r] >= WORLD.cityRuin) {
      ruin(s, city, year, RUIN.war)
      continue
    }
    const p = people[r]
    city.low = p < dieMin || p < dieAt * land.area[r] ? city.low + 1 : 0
    if (city.low >= WORLD.cityLowTicks) {
      ruin(s, city, year, RUIN.starved)
      continue
    }
    live++
    city.size = p * urban
    if (city.size > city.peak) {
      city.peak = city.size
    }
    if (city.eraNow !== v.era) {
      city.eraNow = v.era
    }
    if (eraChanged && city.purpose !== PURPOSE.capital) {
      const next = pickPurpose(s, land, city, v, year)
      if (next !== city.purpose && weights[next] > WORLD.purposeHysteresis * weights[city.purpose]) {
        city.purpose = next
      }
    }
  }
  if (v.era <= ERA.space && v.stage > 0 && live < WORLD.citiesAlive) {
    const foundMin = WORLD.cityMin
    const foundK = WORLD.cityFound * density
    for (let i = 0; i < list.length && live < WORLD.citiesAlive; i++) {
      const r = list[i]
      const p = people[r]
      if (settled[r] >= 2 && s.city[r] === NO_CITY && p >= foundMin && p >= foundK * land.area[r]) {
        const city = newCity(s, land, r, v, year)
        city.size = p * urban
        city.peak = city.size
        live++
      }
    }
  }
  if (live > s.peakCities) {
    s.peakCities = live
  }
  if (cities.length - live > WORLD.ruinsKept) {
    trimRuins(s)
  }
}

/* The end of the world's people: every city becomes a ruin and every country ends. */
export function endAll(s: WorldState, year: number, cause: number): void {
  for (const city of s.cities) {
    if (city.diedAt < 0) {
      ruin(s, city, year, cause)
    }
  }
  for (const c of s.countries) {
    if (c.ended < 0) {
      c.ended = year
      c.cause = LOG.ended
      c.capital = -1
    }
  }
  trimRuins(s)
}
