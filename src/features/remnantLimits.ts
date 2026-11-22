import { GALAXY_A, STELLAR } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { System } from '../engine/systems'
import { Kind } from '../sim/bodies'
import { wrapDelta } from '../sim/period'
import { hash32 } from '../sim/rng'
import { PAIR } from './binaries'
import { feedState } from './cosmos'
import { emitEjecta } from './dustCap'
import { galaxyA } from './galaxyA'
import { haloRecords } from './halos/model'
import { captureHost, noteRemnantExplosion, retireSystem } from './planetSystems'
import { noteStellarHole } from './starLedger'
import { traceEjecta, traceOf, ventMetal } from './metals'

declare module '../engine/events' {
  interface EventMap {
    remnantCollapsed: { id: number; newId: number; x: number; y: number; mass: number }
  }
}

export const REMNANT_LIMITS_ID = 'remnantLimits'

export interface RemnantLedger {
  ventedToHalo: number
  ventedToPool: number
  birthVented: number
  escaped: number
}

export function remnantLedger(region: Region): RemnantLedger {
  return region.state<RemnantLedger>(REMNANT_LIMITS_ID, () => ({ ventedToHalo: 0, ventedToPool: 0, birthVented: 0, escaped: 0 }))
}

/* Mass the box cannot hold as particles joins the hot gas of the nearest halo within 2 r_t, which cools back through the feed; with no halo that near it returns to the cosmic pool. The feed's released total gives it back, so pool + owed + due + released stays constant. */
export function ventToHalo(region: Region, x: number, y: number, mass: number, z?: number | null): void {
  if (!(mass > 0)) {
    return
  }
  const { bodies } = region
  const size = region.period()?.size ?? 0
  let best = -1
  let bestD = 2
  for (const rec of haloRecords(region)) {
    const a = bodies.indexOf(rec.anchorId)
    if (a < 0 || !(rec.M > 0)) {
      continue
    }
    const dx = size > 0 ? wrapDelta(x - bodies.x[a], size) : x - bodies.x[a]
    const dy = size > 0 ? wrapDelta(y - bodies.y[a], size) : y - bodies.y[a]
    const d = Math.hypot(dx, dy) / rec.r_t
    if (d < bestD) {
      bestD = d
      best = rec.uid
    }
  }
  const feed = feedState(region)
  const ledger = remnantLedger(region)
  feed.released -= mass
  ventMetal(region, best, mass, z)
  if (best >= 0) {
    feed.owed[best] = (feed.owed[best] ?? 0) + mass
    ledger.ventedToHalo += mass
  } else {
    feed.pool += mass
    ledger.ventedToPool += mass
  }
}

function explode(region: Region, index: number): void {
  const { bodies } = region
  const id = bodies.id[index]
  const x = bodies.x[index]
  const y = bodies.y[index]
  const vx = bodies.vx[index]
  const vy = bodies.vy[index]
  const mass = bodies.mass[index]
  const reach = bodies.radius[index] + PAIR.ejectaClearance
  const host = captureHost(region, index)
  const trace = traceOf(region, index, 'ia', 0)
  region.removeBody(index)
  noteRemnantExplosion(region, host)
  const from = bodies.count
  const launched = windOff(region, mass)
  const ejecta = emitEjecta(region, x, y, vx, vy, launched, PAIR.typeIaSpeedFactor * STELLAR.supernovaSpeed, reach)
  traceEjecta(region, trace, from, mass, mass - launched)
  ventToHalo(region, x, y, ejecta.remnantMass, trace?.ej)
  region.events.emit('typeIa', { id, x, y, core: mass })
}

function collapseToHole(region: Region, index: number): void {
  const { bodies } = region
  const id = bodies.id[index]
  const x = bodies.x[index]
  const y = bodies.y[index]
  const vx = bodies.vx[index]
  const vy = bodies.vy[index]
  const mass = bodies.mass[index]
  const metal = bodies.metal[index]
  retireSystem(region, id)
  region.removeBody(index)
  const newId = region.addBody({ kind: Kind.BlackHole, x, y, vx, vy, mass })
  region.bodies.metal[region.bodies.indexOf(newId)] = metal
  region.bodies.seed[region.bodies.indexOf(newId)] = hash32(region.seed, newId)
  noteStellarHole(region, mass)
  region.events.emit('remnantCollapsed', { id, newId, x, y, mass })
}

const sweep: System = {
  id: 'remnantLimits.sweep',
  phase: 'post',
  order: 27,
  rateHz: GALAXY_A.remnantHz,
  update(region: Region): void {
    if (!galaxyA(region)) {
      return
    }
    const { bodies } = region
    const over: number[] = []
    for (let i = 0; i < bodies.count; i++) {
      const k = bodies.kind[i]
      if ((k === Kind.WhiteDwarf && bodies.mass[i] > GALAXY_A.wdLimit) || (k === Kind.NeutronStar && bodies.mass[i] > GALAXY_A.nsLimit)) {
        over.push(bodies.id[i])
      }
    }
    over.sort((a, b) => a - b)
    for (const id of over) {
      const i = bodies.indexOf(id)
      if (i < 0) {
        continue
      }
      if (bodies.kind[i] === Kind.WhiteDwarf) {
        explode(region, i)
      } else {
        collapseToHole(region, i)
      }
    }
  },
}

/* Under galaxy A a share of stellar ejecta leaves the box for good as hot intergalactic gas, so it is kept out of the cosmic feed and never returns. Returns the mass left to emit as particles. */
export function windOff(region: Region, mass: number): number {
  if (!galaxyA(region)) {
    return mass
  }
  const blown = GALAXY_A.wind * mass
  remnantLedger(region).escaped += blown
  return mass - blown
}

export const remnantLimitsFeature: Feature = defineFeature({
  id: 'remnantLimits',
  dependsOn: ['dustCap'],
  systems: [sweep],
})
