import { NONE, SALT, WORLD } from './config'
import type { Land } from './land'
import { draw, regionDraw, regionDraws } from './state'
import type { CivVars, WorldState } from './types'

const SETTLED_ROAM = 1
const SETTLED_FARM = 2
const target = new Float64Array(WORLD.regions)

/* What grow's last pass summed for the steps after it in the same tick (a speed-up only, read by cities.ts and countries.ts): the farmed people and area, and each owner's people less devastation. Valid for `world` at tick `ticks` on `land`; the strengths only while the owner stamp holds. Nothing between grow and those reads moves people, devastation or the farmed set. */
export const sums = { world: null as WorldState | null, land: null as Land | null, ticks: -1, stamp: -1, farmPop: 0, farmArea: 0, strength: new Float64Array(WORLD.countryIds) }

export function eraGroup(era: number): number {
  return era <= 3 ? 0 : era === 4 ? 1 : 2
}

const fresh = new Int16Array(WORLD.regions)

/* Settling only rises, so once every habitable region is at `to` (kept in the world's cache) a spread to `to` has nothing left to do. */
function spread(s: WorldState, land: Land, to: number, sea: number, chance: number, year: number, salt: number): void {
  const cache = s.cache
  if (cache.settledLand === land && cache.settledMin >= to) {
    return
  }
  const settled = s.settled
  const list = land.habList
  let n = 0
  let done = 0
  regionDraws(s, year, salt)
  for (let i = 0; i < list.length; i++) {
    const r = list[i]
    if (settled[r] >= to) {
      done++
      continue
    }
    let near = false
    for (let e = land.eStart[r]; e < land.eStart[r + 1] && !near; e++) {
      near = settled[land.eTo[e]] >= to
    }
    for (let e = land.sStart[r]; e < land.sStart[r + 1] && !near; e++) {
      near = land.sDist[e] <= sea && settled[land.sTo[e]] >= to
    }
    if (near && regionDraw(r) < chance) {
      fresh[n++] = r
    }
  }
  for (let i = 0; i < n; i++) {
    settled[fresh[i]] = to
  }
  if (n > 0) {
    cache.settledVer++
  }
  if (done + n === list.length) {
    cache.settledLand = land
    cache.settledMin = to
  }
}

/* RISING: bands roam one region further with an e-fold of roamYears per hop. */
export function roam(s: WorldState, land: Land, dt: number, year: number): void {
  spread(s, land, SETTLED_ROAM, WORLD.seaReach[0], 1 - Math.exp(-dt / WORLD.roamYears), year, SALT.roam)
}

/* SETTLED and later: farming spreads a hop per farmHop years, over sea links in the era's reach. */
export function farm(s: WorldState, land: Land, dt: number, era: number, year: number): void {
  spread(s, land, SETTLED_FARM, WORLD.seaReach[era], 1 - Math.exp(-dt / WORLD.farmHop), year, SALT.farm)
}

/* The founding: one cradle, picked by fertility among the habitable regions. */
export function seedCradle(s: WorldState, land: Land, year: number): void {
  const r = pickWeighted(s, land, land.habList, (r) => land.weight[0][r], year, SALT.cradle)
  if (r >= 0) {
    s.settled[r] = SETTLED_ROAM
    s.cache.settledVer++
  }
}

/* Farming begins in one to three cradles among the roamed regions, the first by fertility and river. */
export function seedFarms(s: WorldState, land: Land, year: number): number {
  const roamed = land.habList.filter((r) => s.settled[r] >= SETTLED_ROAM)
  const pool = roamed.length > 0 ? roamed : land.habList
  const count = 1 + Math.floor(draw(s, 0, year, SALT.cradles) * WORLD.cradlesMax)
  let first = -1
  for (let k = 0; k < count; k++) {
    const r = pickWeighted(s, land, pool, (r) => (s.settled[r] === SETTLED_FARM ? 0 : land.weight[0][r] * land.weight[0][r]), year, SALT.cradles + 1 + k)
    if (r >= 0) {
      s.settled[r] = SETTLED_FARM
      s.cache.settledVer++
      first = first < 0 ? r : first
    }
  }
  return first
}

function pickWeighted(s: WorldState, land: Land, pool: readonly number[], weight: (r: number) => number, year: number, salt: number): number {
  let total = 0
  for (const r of pool) {
    total += weight(r)
  }
  if (total <= 0) {
    return pool.length > 0 ? pool[0] : -1
  }
  let goal = draw(s, land.habList.length, year, salt) * total
  for (const r of pool) {
    goal -= weight(r)
    if (goal < 0 && weight(r) > 0) {
      return r
    }
  }
  return pool[pool.length - 1]
}

/* The civ's total for the world at these variables (design 1.3): in RISING the bands, after it popPerArea x area x era capacity x cover. */
export function totalOf(land: Land, v: CivVars): number {
  return v.stage === 0 ? WORLD.risingPop * land.habArea * (0.1 + 0.9 * v.progress) : WORLD.popPerArea * land.habArea * WORLD.eraCap[v.era] * v.cover
}

/* The share of its weight a region loses to plague or famine: the full harm while sick or starving, healing with an e-fold of scarYears after. */
export function harmOf(s: WorldState, r: number, year: number): number {
  let keep = 1
  const sick = s.sickAt[r]
  if (sick >= 0) {
    const past = year - sick - WORLD.sickYears
    keep *= 1 - (past <= 0 ? WORLD.harm : past < 6 * WORLD.scarYears ? WORLD.harm * Math.exp(-past / WORLD.scarYears) : 0)
  }
  if (s.hungerAt[r] >= 0) {
    const fed = s.fedAt[r]
    const past = fed < 0 ? 0 : year - fed
    keep *= 1 - (past < 6 * WORLD.scarYears ? WORLD.harm * Math.exp(-past / WORLD.scarYears) : 0)
  }
  return 1 - keep
}

/* The first year from which no region keeps any harm (harmOf is 0 everywhere): a starving field never heals while unfed. */
function harmUntilOf(s: WorldState): number {
  let until = -Infinity
  const scar = 6 * WORLD.scarYears
  for (let r = 0; r < s.sickAt.length; r++) {
    const sick = s.sickAt[r]
    if (sick >= 0) {
      until = Math.max(until, sick + WORLD.sickYears + scar)
    }
    if (s.hungerAt[r] >= 0) {
      const fed = s.fedAt[r]
      until = fed < 0 ? Infinity : Math.max(until, fed + scar)
    }
  }
  return until
}

/* Population relaxes toward the civ's total, spread by area x the era's weights x access (design 4.2); unfarmed roamed land holds bands only, and plague or famine cuts a struck region's weight. Devastation heals with an e-fold of devastFold years. Returns the people after. */
export function grow(s: WorldState, land: Land, v: CivVars, dt: number, relax: number, year: number): number {
  const group = land.weight[eraGroup(v.era)]
  const rising = v.stage === 0
  const total = totalOf(land, v)
  const heal = Math.exp(-dt / WORLD.devastFold)
  const devast = s.devast
  const settled = s.settled
  const owner = s.owner
  const people = s.pop
  const sick = s.sickAt
  const hunger = s.hungerAt
  const list = land.habList
  const roamShare = rising ? 1 : WORLD.roamWeight
  const unowned = WORLD.unownedAccess
  const cache = s.cache
  if (cache.harmDirty) {
    cache.harmUntil = harmUntilOf(s)
    cache.harmDirty = false
  }
  const harmed = year < cache.harmUntil
  let sum = 0
  for (let i = 0; i < list.length; i++) {
    const r = list[i]
    const d = devast[r]
    if (d !== 0) {
      devast[r] = d * heal
    }
    const st = settled[r]
    let w = 0
    if (st === SETTLED_FARM && !rising) {
      w = group[r] * (owner[r] === NONE ? unowned : 1) * (1 - 0.5 * devast[r])
      if (harmed && (sick[r] >= 0 || hunger[r] >= 0)) {
        w *= 1 - harmOf(s, r, year)
      }
    } else if (st >= SETTLED_ROAM) {
      w = group[r] * roamShare
    }
    target[r] = w
    sum += w
  }
  const f = 1 - Math.exp(-relax)
  const scale = sum > 0 ? total / sum : 0
  let pop = 0
  if (rising) {
    for (let i = 0; i < list.length; i++) {
      const r = list[i]
      people[r] += (scale * target[r] - people[r]) * f
      pop += people[r]
    }
    sums.world = null
    return pop
  }
  const strength = sums.strength
  strength.fill(0)
  const area = land.area
  let farmPop = 0
  let farmArea = 0
  for (let i = 0; i < list.length; i++) {
    const r = list[i]
    people[r] += (scale * target[r] - people[r]) * f
    const p = people[r]
    pop += p
    if (settled[r] >= SETTLED_FARM) {
      farmPop += p
      farmArea += area[r]
    }
    const o = owner[r]
    if (o !== NONE) {
      strength[o] += p * (1 - devast[r])
    }
  }
  sums.world = s
  sums.land = land
  sums.ticks = s.ticks
  sums.stamp = s.cache.stamp
  sums.farmPop = farmPop
  sums.farmArea = farmArea
  return pop
}

/* The people the world holds now. */
export function peopleOf(s: WorldState, land: Land): number {
  let pop = 0
  for (const r of land.habList) {
    pop += s.pop[r]
  }
  return pop
}
