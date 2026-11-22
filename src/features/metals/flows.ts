import { GALAXY_A } from '../../config'
import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { wrapDelta } from '../../sim/period'
import { galaxyA } from '../galaxyA'
import { haloRecords } from '../halos/model'
import { METALS, metalLedger, metalsOn, type MetalChannel } from './state'

/* A parcel leaving a body: src is the body's metal fraction, ej the ejecta's (src plus the channel's yield). channel names the yield, or is null for a parcel that only carries its metal along. */
export interface Trace {
  src: number
  ej: number
  channel: MetalChannel | null
}

export function zOf(region: Region, index: number): number {
  const m = region.bodies.mass[index]
  return m > 0 ? region.bodies.metal[index] / m : 0
}

export function physMass(gameMass: number): number {
  return gameMass * METALS.physPerGame
}

export function ccYield(gameMass: number): number {
  return Math.min(METALS.ccMax, METALS.ccBase + METALS.ccSlope * Math.max(0, physMass(gameMass) - 8))
}

export function traceOf(region: Region, index: number, channel: MetalChannel | null, p: number): Trace | null {
  if (!metalsOn(region)) {
    return null
  }
  const src = zOf(region, index)
  const ej = channel === 'ia' ? src + METALS.iaYield * Math.max(0, 1 - src) : src + p
  return { src, ej, channel }
}

export function plainTrace(region: Region, metal: number, mass: number): Trace | null {
  if (!metalsOn(region)) {
    return null
  }
  const src = mass > 0 ? metal / mass : 0
  return { src, ej: src, channel: null }
}

export function setMetal(region: Region, index: number, mass: number, z: number): void {
  region.bodies.metal[index] = mass * z
}

export function addMetal(region: Region, index: number, mass: number, z: number): void {
  region.bodies.metal[index] += mass * z
}

/* Takes mass * z of metal off a body. A take larger than the body holds is clamped at zero, and the shortfall is booked (negative) as lost so the audit still closes. */
export function takeMetal(region: Region, index: number, mass: number, z: number): void {
  const { metal } = region.bodies
  const next = metal[index] - mass * z
  if (next < 0) {
    metalLedger(region).lost += next
    metal[index] = 0
  } else {
    metal[index] = next
  }
}

export function stampGrains(region: Region, from: number, z: number): void {
  const { bodies } = region
  for (let i = from; i < bodies.count; i++) {
    bodies.metal[i] = bodies.mass[i] * z
  }
}

export function noteEscape(region: Region, mass: number, z: number): void {
  metalLedger(region).escaped += mass * z
}

export function noteLost(region: Region, mass: number, z: number): void {
  metalLedger(region).lost += mass * z
}

export function windShare(region: Region): number {
  return galaxyA(region) ? GALAXY_A.wind : 0
}

/* Ejecta of mass `ejected` left the source: the grains from `from` carry the ejecta composition, `blown` of it left the box as galaxy A's wind, the yield is counted, and ejectaShare of the fresh yield moves onto the older gas nearby. */
export function traceEjecta(region: Region, trace: Trace | null, from: number, ejected: number, blown: number): void {
  if (trace === null) {
    return
  }
  stampGrains(region, from, trace.ej)
  noteEscape(region, blown, trace.ej)
  if (trace.channel !== null) {
    metalLedger(region).made[trace.channel] += (trace.ej - trace.src) * ejected
  }
  if (METALS.ejectaShare > 0 && trace.ej > trace.src) {
    shareYield(region, trace, from)
  }
}

function shareYield(region: Region, trace: Trace, from: number): void {
  const { bodies } = region
  if (from >= bodies.count) {
    return
  }
  const fresh = bodies.count - from
  const near = nearbyDust(region, bodies.x[from], bodies.y[from], METALS.depositReach, METALS.depositCount + fresh)
    .filter((i) => i < from)
    .slice(0, METALS.depositCount)
  let total = 0
  for (const i of near) {
    total += bodies.mass[i]
  }
  let grains = 0
  for (let i = from; i < bodies.count; i++) {
    grains += bodies.mass[i]
  }
  if (!(total > 0) || !(grains > 0)) {
    return
  }
  const moved = METALS.ejectaShare * (trace.ej - trace.src) * grains
  for (let i = from; i < bodies.count; i++) {
    bodies.metal[i] -= (moved * bodies.mass[i]) / grains
  }
  for (const i of near) {
    bodies.metal[i] += (moved * bodies.mass[i]) / total
  }
}

/* The halo that ventToHalo would pick: the nearest within 2 r_t, or -1. */
export function nearestHalo(region: Region, x: number, y: number): number {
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
  return best
}

export function ventMetal(region: Region, uid: number, mass: number, z: number | null | undefined): void {
  if (z === null || z === undefined || !metalsOn(region)) {
    return
  }
  const ledger = metalLedger(region)
  if (uid >= 0) {
    ledger.owed[uid] = (ledger.owed[uid] ?? 0) + mass * z
  } else {
    ledger.pool += mass * z
  }
}

export function nearbyDust(region: Region, x: number, y: number, reach: number, count: number): number[] {
  const { bodies } = region
  const size = region.period()?.size ?? 0
  const near: { i: number; d: number }[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Dust) {
      continue
    }
    const dx = size > 0 ? wrapDelta(bodies.x[i] - x, size) : bodies.x[i] - x
    const dy = size > 0 ? wrapDelta(bodies.y[i] - y, size) : bodies.y[i] - y
    const d = Math.hypot(dx, dy)
    if (d <= reach) {
      near.push({ i, d })
    }
  }
  near.sort((a, b) => a.d - b.d || bodies.id[a.i] - bodies.id[b.i])
  return near.slice(0, count).map((n) => n.i)
}
