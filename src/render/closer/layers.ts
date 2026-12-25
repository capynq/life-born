import { hash32 } from '../../sim/rng'
import { ERA, PURPOSE } from '../../systems/world/config'
import { CAUSE, type CloserCity } from './types'

/* Which lots stand, in which era, and what they are for (design 5.5). Lot k is built while lots(size) > k. Its era is the era whose nominal ring holds k, never older than the town's founding: so a ring belongs to an era by its place in the plan alone, and growing never re-dates a lot. A new era rebuilds the downtown and every lot more than LAG eras old, except an old quarter of the founding ring. The design's build-year formula (founded + k / lots(peak) x the town's age) was not used: E4 and E5 last about 270 and 1,100 years of a town life of 11,000 [m probe], so it would date most lots of a space-age town to the farming ages, and it creeps every tick. */
export const STATUS = { empty: 0, built: 1, abandoned: 2, ruin: 3 } as const
export const DISTRICT = { home: 0, core: 1, purpose: 2, landmark: 3, covered: 4 } as const

/* A typical town at the close of each era, in population units (the probe's medians, temperate seeds). */
const NOMINAL_SIZE = [0.003, 0.03, 0.15, 0.45, 8, 35, 95, 160]
const LAG = 1
/* The share of lots one era behind that a new era rebuilds (keyed by lot, so the same lots each time). */
const REBUILD = 0.45
/* The share of the stone-age core kept as an old town through every later era (design 5.5: an old town in the middle). */
const HERITAGE = 0.86

export function lotsFor(size: number): number {
  const L = Math.log2(1 + Math.max(0, size) * 1000)
  return Math.round(4.4 * L ** 1.6)
}

/* What the layers need of a town's plan and its ground: a draw, an angle and a distance per lot in the order they are built on, and the ways to the water and the hills. */
export interface LotPlan {
  count: number
  u: Float32Array
  a: Float32Array
  d: Float32Array
}
export interface LotGround {
  toWater: readonly [number, number] | readonly number[]
  toHill: readonly [number, number] | readonly number[]
}

const angleGap = (a: number, b: number): number => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

export const RING = NOMINAL_SIZE.map((s) => lotsFor(s))

/* The era a lot was first built in, by its ring. */
export function builtEra(k: number, eraFounded: number, eraNow: number): number {
  let e = eraFounded
  while (e < eraNow && k >= RING[e]) {
    e++
  }
  return e
}

export interface Layers {
  status: Uint8Array
  era: Uint8Array
  district: Uint8Array
  /* The part of its height a building stands at (1 but while it is going up). */
  rise: Float32Array
  /* Lots built (now), ever built (peak), and the downtown's size. */
  now: number
  peak: number
  downtown: number
  landmark: number
  /* The radius of the built town in the plan's metric. */
  radius: number
  peakRadius: number
  /* The purpose district's direction (radians). */
  dir: number
}

export function makeLayers(n: number): Layers {
  return { status: new Uint8Array(n), era: new Uint8Array(n), district: new Uint8Array(n), rise: new Float32Array(n), now: 0, peak: 0, downtown: 0, landmark: 0, radius: 0, peakRadius: 0, dir: 0 }
}

function purposeDir(city: CloserCity, g: LotGround): number {
  const keyed = (hash32(city.seed, 0x64697221) / 4294967296) * Math.PI * 2
  const [wx, wy] = g.toWater
  const [hx, hy] = g.toHill
  switch (city.purpose) {
    case PURPOSE.port:
    case PURPOSE.industry:
    case PURPOSE.spaceport:
      return wx !== 0 || wy !== 0 ? Math.atan2(wy * 1.3, wx) : keyed
    case PURPOSE.mining:
      return hx !== 0 || hy !== 0 ? Math.atan2(hy * 1.3, hx) : keyed
    case PURPOSE.science:
      return wx !== 0 || wy !== 0 ? Math.atan2(-wy * 1.3, -wx) : keyed
    default:
      return keyed
  }
}

/* Where a purpose builds its district (design 5.4): farms and a fortress's barracks on the outer ring, a shrine's quarter round its temple, the rest in a sector toward their resource. */
function inDistrict(purpose: number, k: number, lots: number, downtown: number, gap: number, width: number): boolean {
  switch (purpose) {
    case PURPOSE.capital:
      return false
    case PURPOSE.farming:
      return k > lots * 0.62
    case PURPOSE.fortress:
      return k > lots * 0.72
    case PURPOSE.holy:
      return k >= downtown && k < Math.max(downtown + 6, downtown * 3.5)
    default:
      return gap < width && k > downtown + 1
  }
}

function eraOfLot(k: number, u: number, city: CloserCity, eraNow: number, downtown: number): number {
  const b = builtEra(k, city.eraFounded, eraNow)
  if (k < downtown) {
    return eraNow
  }
  if (k < RING[ERA.earlyModern] && eraNow >= ERA.kingdoms && b <= ERA.earlyModern && (u * 31) % 1 < HERITAGE) {
    return Math.min(eraNow, Math.max(b, ERA.kingdoms), ERA.earlyModern)
  }
  const kept = Math.max(b, eraNow - LAG)
  const gap = eraNow - kept
  const v = (u * 7919) % 1
  return gap > 0 && v < 1 - Math.pow(1 - REBUILD, gap) ? eraNow : kept
}

/* The lot layers of a city as it stands. A dead town keeps every lot it ever built, as a ruin of its own era. A survivor of a Fall builds its new village in the centre and keeps the rest as ruins of the era it fell from. */
export function layLots(city: CloserCity, plan: LotPlan, g: LotGround, out: Layers): Layers {
  const n = plan.count
  const dead = city.cause !== CAUSE.none
  const peak = Math.min(n, Math.max(lotsFor(city.peak), dead ? 1 : 0))
  const now = dead ? 0 : Math.min(peak, lotsFor(city.size))
  const fell = !dead && city.fallEra >= 0 && city.fallEra > city.eraNow
  const eraThen = fell ? city.fallEra : city.eraNow
  const downtown = Math.max(1, Math.round((eraThen >= 5 ? 0.15 : 0.1) * (dead ? peak : now)))
  out.now = now
  out.peak = peak
  out.downtown = downtown
  out.landmark = 0
  out.dir = purposeDir(city, g)
  out.status.fill(STATUS.empty)
  out.district.fill(DISTRICT.home)
  out.rise.fill(1)
  const width = city.purpose === PURPOSE.port || city.purpose === PURPOSE.mining ? 0.9 : 0.75
  const lots = dead ? peak : now
  /* After the Fall the survivors build in their own era's measure (a village of huts at the core) and live on in the dark shells of the old city beyond it. */
  const rebuilt = fell ? Math.min(now, Math.max(1, RING[Math.max(ERA.villages, city.eraNow)])) : now
  for (let k = 0; k < peak; k++) {
    const u = plan.u[k]
    const live = k < now
    if (dead) {
      out.status[k] = STATUS.ruin
      out.era[k] = eraOfLot(k, u, city, city.eraNow, downtown)
    } else if (fell && live && k >= rebuilt) {
      out.status[k] = STATUS.abandoned
      out.era[k] = eraOfLot(k, u, city, eraThen, Math.max(1, Math.round(0.1 * peak)))
    } else if (fell && !live) {
      out.status[k] = STATUS.ruin
      out.era[k] = eraOfLot(k, u, city, eraThen, Math.max(1, Math.round(0.1 * peak)))
    } else if (live) {
      out.status[k] = STATUS.built
      out.era[k] = eraOfLot(k, u, city, city.eraNow, downtown)
    } else {
      out.status[k] = STATUS.abandoned
      out.era[k] = eraOfLot(k, u, city, city.eraNow, downtown)
    }
    if (k < downtown || (city.purpose === PURPOSE.capital && k < downtown * 2.5)) {
      out.district[k] = DISTRICT.core
    } else if (inDistrict(city.purpose, k, lots, downtown, angleGap(plan.a[k], out.dir), width)) {
      out.district[k] = DISTRICT.purpose
    }
  }
  out.district[0] = DISTRICT.landmark
  if (city.purpose === PURPOSE.port || city.purpose === PURPOSE.mining || city.purpose === PURPOSE.industry || city.purpose === PURPOSE.spaceport) {
    for (let k = 1; k < peak; k++) {
      if (out.district[k] === DISTRICT.purpose) {
        out.landmark = k
        out.district[k] = DISTRICT.landmark
        break
      }
    }
  }
  const last = Math.max(0, (dead ? peak : now) - 1)
  out.radius = (dead ? peak : now) > 0 ? plan.d[last] + 4 : 0
  out.peakRadius = peak > 0 ? plan.d[Math.max(0, peak - 1)] + 4 : 0
  return out
}
