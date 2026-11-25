import { LIFE } from '../config'
import { YOUNG_AMPLITUDE, YOUNG_TAU, type HazardRow } from './bombardment'
import { formsAt } from './formation'
import type { PlanetSpec } from './types'

/* What the ladder needs to know about one world: the keys of its draws, the time its impact flux starts to count (a0, birth plus its forming time) and its focus weight, whether it is tidally locked, and the star age before which a locked world's flares hold it at microbes. Times are on the clock the caller keeps (region.time). */
export interface LifeWorld {
  seed: number
  sysId: number
  a0: number
  w: number
  locked: boolean
  flareFrom: number
}

/* A slot that is not a bombardment target (a giant or sub-Neptune) takes no hits, so its weight is 0 and its clock runs at the plain rate. */
export function lifeWorld(row: HazardRow, planet: PlanetSpec, bornAt: number, locked: boolean): LifeWorld {
  const k = row.planets.findIndex((candidate) => candidate.index === planet.index)
  return {
    seed: row.seed,
    sysId: row.sysId,
    a0: bornAt + (k >= 0 ? row.forms[k] : formsAt(row.seed, row.sysId, planet)),
    w: k >= 0 ? row.weight[k] : 0,
    locked,
    flareFrom: bornAt + LIFE.flareAge,
  }
}

interface Clock {
  b: number
  k: number
}

function clockOf(world: LifeWorld): Clock {
  const cc = LIFE.clockDelta * LIFE.clockFlux * world.w
  return { b: 1 + cc, k: cc * YOUNG_AMPLITUDE }
}

/* The progress clock: a world's habitable seconds count 1 / (1 + delta x mu2(age)) each, where mu2 = F2 x w x (1 + A exp(-age / tau)) is the analytic flux of 10 km impacts and delta is the recovery time of one hit. This is its closed-form integral from the world's a0, so a tick, a replay and one long step agree. */
function progressAt(c: Clock, a0: number, t: number): number {
  const a = Math.max(0, t - a0)
  return (a + YOUNG_TAU * Math.log(c.b + c.k * Math.exp(-a / YOUNG_TAU))) / c.b
}

export function clockBetween(world: LifeWorld, t1: number, t2: number): number {
  if (t2 <= t1) {
    return 0
  }
  const c = clockOf(world)
  return progressAt(c, world.a0, t2) - progressAt(c, world.a0, t1)
}

/* The time at which `amount` of progress has banked since `from`, the inverse of clockBetween. */
export function clockSolve(world: LifeWorld, from: number, amount: number): number {
  if (amount <= 0) {
    return from
  }
  const c = clockOf(world)
  const z = (c.b * (progressAt(c, world.a0, from) + amount)) / YOUNG_TAU
  const a = YOUNG_TAU * (z - Math.log(c.b) + Math.log1p(-c.k * Math.exp(-z)))
  return Math.max(from, world.a0 + a)
}
