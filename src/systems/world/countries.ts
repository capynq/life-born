import { touched } from './borders'
import { FORM, LOG, NO_CITY, NONE, PURPOSE, SALT, WORLD } from './config'
import { sums } from './growth'
import { hopsFrom, type Land } from './land'
import { addLog, cityById, draw, inDark, regionDraw, regionDraws } from './state'
import type { City, Country, WorldState } from './types'

const strengthOf = new Float64Array(WORLD.countryIds)
const fresh = new Int16Array(2 * WORLD.regions)

export function isAlive(c: Country): boolean {
  return c.ended < 0
}

/* A country that ends never lives again, so every country before the first living one stays ended: the count starts there (a speed-up only, kept in the world's cache). */
export function aliveCount(s: WorldState): number {
  const cache = s.cache
  if (cache.aliveStamp === cache.stamp) {
    return cache.aliveN
  }
  const list = s.countries
  let lo = cache.firstAlive
  while (lo < list.length && list[lo].ended >= 0) {
    lo++
  }
  s.cache.firstAlive = lo
  let n = 0
  for (let i = lo; i < list.length; i++) {
    n += list[i].ended < 0 ? 1 : 0
  }
  cache.aliveStamp = cache.stamp
  cache.aliveN = n
  return n
}

/* Regions holding a union member line (kept in the world's cache by setOwner and the unions). */
export function memberCount(s: WorldState): number {
  const cache = s.cache
  if (cache.members < 0) {
    let n = 0
    for (let r = 0; r < s.member.length; r++) {
      n += s.member[r] !== NONE ? 1 : 0
    }
    cache.members = n
  }
  return cache.members
}

/* The one writer of a union member line. */
export function setMember(s: WorldState, region: number, line: number): void {
  const cache = s.cache
  if (cache.members >= 0) {
    cache.members += (line !== NONE ? 1 : 0) - (s.member[region] !== NONE ? 1 : 0)
  }
  s.member[region] = line
}

/* The palette slot least used by the living countries, ties broken by a keyed rotation: fixed at founding, so a conquest never recolours the others. */
function pickColour(s: WorldState, id: number, year: number): number {
  const used = new Array<number>(WORLD.palette).fill(0)
  for (const c of s.countries) {
    if (c.ended < 0) {
      used[c.colour]++
    }
  }
  const start = Math.floor(draw(s, id, year, SALT.colour) * WORLD.palette)
  let best = start
  for (let k = 0; k < WORLD.palette; k++) {
    const slot = (start + k) % WORLD.palette
    if (used[slot] < used[best]) {
      best = slot
    }
  }
  return best
}

export function canFound(s: WorldState): boolean {
  return s.countries.length < WORLD.countryIds && aliveCount(s) < WORLD.countriesAlive
}

/* A new country with no land yet, its traits drawn at founding. `root` revives an old culture's name, unless a living country already bears it. */
export function newCountry(s: WorldState, capital: number, year: number, parent = -1, root = -1): Country {
  const id = s.countries.length
  const revived = root >= 0 && !s.countries.some((o) => o.ended < 0 && o.root === root)
  const c: Country = {
    id,
    parent,
    founded: year,
    ended: -1,
    cause: 0,
    root: revived ? root : id,
    aggr: draw(s, id, year, SALT.traits),
    open: draw(s, id, year, SALT.traits + 1),
    capital,
    colour: pickColour(s, id, year),
    strength: 0,
    regions: 0,
    form: FORM.plain,
    partner: -1,
  }
  s.countries.push(c)
  touched(s)
  const seat = capital >= 0 ? cityById(s, capital) : undefined
  if (seat !== undefined) {
    seat.purpose = PURPOSE.capital
  }
  return c
}

/* A new country holding one region, logged as founded. */
export function foundCountry(s: WorldState, region: number, capital: number, year: number, parent = -1, root = -1): Country {
  const c = newCountry(s, capital, year, parent, root)
  setOwner(s, region, c.id)
  addLog(s, year, LOG.founded, c.id, parent, region)
  return c
}

/* A capital that is no longer one goes back to the purpose it was founded with. */
export function demoteCapital(s: WorldState, cityId: number): void {
  const city = cityId >= 0 ? cityById(s, cityId) : undefined
  if (city !== undefined && city.diedAt < 0 && city.purpose === PURPOSE.capital) {
    city.purpose = city.origin === PURPOSE.capital ? PURPOSE.farming : city.origin
  }
}

/* Whether region r lies within the era's reach of any living capital. */
export function nearCapital(s: WorldState, land: Land, r: number, era: number): boolean {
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

/* The one writer of a region's owner. A change of owner clears its union member line; a union sets it again after. */
export function setOwner(s: WorldState, region: number, id: number): void {
  const old = s.owner[region]
  setMember(s, region, NONE)
  if (old !== NONE) {
    s.countries[old].regions--
  }
  s.owner[region] = id
  touched(s)
  if (id !== NONE) {
    s.countries[id].regions++
    if (s.culture[region] === NONE) {
      s.culture[region] = id
    }
  }
  const cityId = s.city[region]
  if (cityId !== NO_CITY) {
    const city = cityById(s, cityId)
    if (city !== undefined) {
      city.country = id
    }
  }
}

export function endCountry(s: WorldState, c: Country, year: number, cause: number): void {
  if (c.ended >= 0) {
    return
  }
  c.ended = year
  touched(s)
  c.cause = cause
  c.capital = -1
  c.strength = 0
}

/* The capital's region, or -1. */
export function capitalRegion(s: WorldState, c: Country): number {
  if (c.capital < 0) {
    return -1
  }
  const city = cityById(s, c.capital)
  return city !== undefined && city.diedAt < 0 ? city.region : -1
}

/* Hops from the country's capital within the era's sea reach, or null when it has no capital. */
export function capitalHops(s: WorldState, land: Land, c: Country, era: number): Uint8Array | null {
  const r = capitalRegion(s, c)
  return r < 0 ? null : hopsFrom(land, r, WORLD.seaReach[era])
}

/* The largest live city the country holds, ties to the lower id. */
export function largestCity(s: WorldState, id: number): City | undefined {
  let best: City | undefined
  for (const city of s.cities) {
    if (city.diedAt < 0 && s.owner[city.region] === id && (best === undefined || city.size > best.size)) {
      best = city
    }
  }
  return best
}

/* Every living country keeps a capital it holds: a lost or ruined capital moves to its largest city. */
export function checkCapitals(s: WorldState, year: number): void {
  for (const c of s.countries) {
    if (c.ended >= 0) {
      continue
    }
    const r = capitalRegion(s, c)
    if (r >= 0 && s.owner[r] === c.id) {
      continue
    }
    demoteCapital(s, c.capital)
    const next = largestCity(s, c.id)
    c.capital = next === undefined ? -1 : next.id
    if (next !== undefined) {
      next.purpose = PURPOSE.capital
      addLog(s, year, LOG.capitalMoved, c.id, -1, next.region)
    }
  }
}

/* Unowned farmland next to a country, within its reach of hops from the capital, joins it with an e-fold of the era's claim years; the strongest bordering country takes it. The keyed draw comes first, so a region that does not claim this tick costs no neighbour scan. */
/* Whether any neighbour by land, or by a sea link in reach, is owned: a region with none cannot be claimed, so it needs no draw. */
function ownedNear(land: Land, owner: Uint8Array, r: number, sea: number): boolean {
  for (let e = land.eStart[r]; e < land.eStart[r + 1]; e++) {
    if (owner[land.eTo[e]] !== NONE) {
      return true
    }
  }
  for (let e = land.sStart[r]; e < land.sStart[r + 1]; e++) {
    if (land.sDist[e] <= sea && owner[land.sTo[e]] !== NONE) {
      return true
    }
  }
  return false
}

export function claim(s: WorldState, land: Land, era: number, dt: number, year: number): void {
  const chance = 1 - Math.exp(-dt / WORLD.claimYears[era])
  if (chance <= 0 || inDark(s, year)) {
    return
  }
  const cache = s.cache
  if (cache.claimLand === land && cache.claimStamp === cache.stamp && cache.claimVer === cache.settledVer) {
    return
  }
  const reach = WORLD.reach[era]
  const sea = WORLD.seaReach[era]
  const owner = s.owner
  const settled = s.settled
  const list = land.habList
  let n = 0
  let open = 0
  regionDraws(s, year, SALT.claim)
  for (let i = 0; i < list.length; i++) {
    const r = list[i]
    if (owner[r] !== NONE || settled[r] < 2) {
      continue
    }
    open++
    if (!ownedNear(land, owner, r, sea) || regionDraw(r) >= chance) {
      continue
    }
    let best = -1
    let bestStrength = 0
    for (let k = 0; k < 2; k++) {
      const start = k === 0 ? land.eStart : land.sStart
      const to = k === 0 ? land.eTo : land.sTo
      for (let e = start[r]; e < start[r + 1]; e++) {
        const o = owner[to[e]]
        if (o === NONE || o === best || (k === 1 && land.sDist[e] > sea)) {
          continue
        }
        const c = s.countries[o]
        const hops = capitalHops(s, land, c, era)
        if (hops === null || hops[r] > reach) {
          continue
        }
        if (best < 0 || c.strength > bestStrength || (c.strength === bestStrength && o < best)) {
          best = o
          bestStrength = c.strength
        }
      }
    }
    if (best >= 0) {
      fresh[n++] = r
      fresh[n++] = best
    }
  }
  for (let i = 0; i < n; i += 2) {
    setOwner(s, fresh[i], fresh[i + 1])
  }
  if (open === 0) {
    cache.claimLand = land
    cache.claimStamp = cache.stamp
    cache.claimVer = cache.settledVer
  }
}

/* Strength: the people a country holds, less its devastation (design 4.3; the era's tech and K are common to all and left out). Countries with no land end. */
export function updateStrength(s: WorldState, land: Land, year: number): void {
  let strength = strengthOf
  if (sums.world === s && sums.land === land && sums.ticks === s.ticks && sums.stamp === s.cache.stamp) {
    strength = sums.strength
  } else {
    strengthOf.fill(0)
    const owner = s.owner
    const pop = s.pop
    const devast = s.devast
    const list = land.habList
    for (let i = 0; i < list.length; i++) {
      const r = list[i]
      const o = owner[r]
      if (o !== NONE) {
        strengthOf[o] += pop[r] * (1 - devast[r])
      }
    }
  }
  for (const c of s.countries) {
    if (c.ended >= 0) {
      continue
    }
    c.strength = strength[c.id]
    if (c.regions <= 0) {
      endCountry(s, c, year, LOG.conquest)
    }
  }
}
