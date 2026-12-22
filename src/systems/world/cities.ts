import { touched } from './borders'
import { ERA, LOG, NO_CITY, NONE, PURPOSE, PURPOSE_COUNT, RUIN, SALT, WORLD } from './config'
import { aliveCount, canFound, foundCountry, nearCapital } from './countries'
import { targetCount } from './politics'
import { sums } from './growth'
import type { Land } from './land'
import { addLog, draw, inDark } from './state'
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

function bestPurpose(s: WorldState, w: Float64Array, id: number, year: number): number {
  let best: number = PURPOSE.farming
  let bestV = -1
  for (let k = 1; k < PURPOSE_COUNT; k++) {
    const v = w[k] === 0 ? 0 : w[k] * (0.85 + 0.3 * draw(s, id * 16 + k, year, SALT.city))
    if (v > bestV) {
      bestV = v
      best = k
    }
  }
  return best
}

/* Live spaceports per country, counted once per city pass and kept as purposes change in it. */
const ports = new Int32Array(WORLD.countryIds)
let portsFor: WorldState | null = null

function countPorts(s: WorldState): void {
  ports.fill(0)
  for (const c of s.cities) {
    if (c.diedAt < 0 && c.country !== NONE && c.purpose === PURPOSE.spaceport) {
      ports[c.country]++
    }
  }
}

function pickPurpose(s: WorldState, land: Land, city: City, v: CivVars, year: number): number {
  const country = city.country === NONE ? undefined : s.countries[city.country]
  if (v.era >= ERA.space && portsFor !== s) {
    countPorts(s)
    portsFor = s
  }
  const w = purposeWeights(land, city.region, v.era, v.K, country?.aggr ?? 0.5, country === undefined ? 1 : ports[country.id])
  return bestPurpose(s, w, city.id, year)
}

function setPurpose(city: City, purpose: number): void {
  if (city.country !== NONE) {
    ports[city.country] += (purpose === PURPOSE.spaceport ? 1 : 0) - (city.purpose === PURPOSE.spaceport ? 1 : 0)
  }
  city.purpose = purpose
}

export function ruin(s: WorldState, city: City, year: number, cause: number): void {
  s.cache.cityVer++
  if (city.purpose === PURPOSE.spaceport && city.country !== NONE) {
    ports[city.country]--
  }
  city.diedAt = year
  city.cause = cause
  s.city[city.region] = NO_CITY
}

/* Ruins past ruinsKept go, oldest first. */
export function trimRuins(s: WorldState): void {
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

/* After a Fall, until the world again holds N* countries, a new town does not make itself a country: countries come back one by one through the rise (fall.ts). */
function recovering(s: WorldState, v: CivVars): boolean {
  return s.fallAt >= 0 && aliveCount(s) < targetCount(v.K, v.era)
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
  s.cache.cityVer++
  s.city[r] = city.id
  if (city.id === 0) {
    addLog(s, year, LOG.firstCity, city.id, -1, r)
  }
  if (s.owner[r] === NONE && !nearCapital(s, land, r, v.era) && canFound(s) && !recovering(s, v)) {
    foundCountry(s, r, city.id, year)
    city.country = s.owner[r]
    setPurpose(city, PURPOSE.capital)
  } else {
    setPurpose(city, pickPurpose(s, land, city, v, year))
  }
  city.origin = city.purpose
  return city
}

/* Cities (design 4.5): deaths, then foundings in region order, then sizes; purposes re-pick at an era change with hysteresis. No new city after the leap. */
export function updateCities(s: WorldState, land: Land, v: CivVars, eraChanged: boolean, year: number): void {
  const people = s.pop
  const settled = s.settled
  const devast = s.devast
  const list = land.habList
  const areas = land.area
  let pop = 0
  let area = 0
  if (sums.world === s && sums.land === land && sums.ticks === s.ticks) {
    pop = sums.farmPop
    area = sums.farmArea
  } else {
    for (let i = 0; i < list.length; i++) {
      const r = list[i]
      if (settled[r] >= 2) {
        pop += people[r]
        area += areas[r]
      }
    }
  }
  const density = area > 0 ? pop / area : 0
  const dieAt = WORLD.cityDie * WORLD.cityFound * density
  const dieMin = WORLD.cityDie * WORLD.cityMin
  const urban = WORLD.urban[v.era]
  const cityRuin = WORLD.cityRuin
  const lowTicks = WORLD.cityLowTicks
  const era = v.era
  const cache = s.cache
  if (cache.liveVer !== cache.cityVer) {
    cache.live = s.cities.filter((c) => c.diedAt < 0)
    cache.liveVer = cache.cityVer
  }
  const alive = cache.live
  portsFor = null
  let live = 0
  for (let i = 0; i < alive.length; i++) {
    const city = alive[i]
    const r = city.region
    if (devast[r] >= cityRuin) {
      ruin(s, city, year, RUIN.war)
      continue
    }
    const p = people[r]
    const low = p < dieMin || p < dieAt * areas[r] ? city.low + 1 : 0
    city.low = low
    if (low >= lowTicks) {
      ruin(s, city, year, RUIN.starved)
      continue
    }
    live++
    const size = p * urban
    city.size = size
    if (size > city.peak) {
      city.peak = size
    }
    if (city.eraNow !== era) {
      city.eraNow = era
    }
    if (eraChanged && city.purpose !== PURPOSE.capital) {
      const next = pickPurpose(s, land, city, v, year)
      if (next !== city.purpose && weights[next] > WORLD.purposeHysteresis * weights[city.purpose]) {
        setPurpose(city, next)
      }
    }
  }
  if (v.era <= ERA.space && v.stage > 0 && live < WORLD.citiesAlive && !inDark(s, year)) {
    const foundMin = WORLD.cityMin
    const foundK = WORLD.cityFound * density
    const cityOf = s.city
    for (let i = 0; i < list.length && live < WORLD.citiesAlive; i++) {
      const r = list[i]
      const p = people[r]
      if (settled[r] >= 2 && cityOf[r] === NO_CITY && p >= foundMin && p >= foundK * areas[r]) {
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
  if (s.cities.length - live > WORLD.ruinsKept) {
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
      touched(s)
      c.cause = LOG.ended
      c.capital = -1
    }
  }
  trimRuins(s)
}
