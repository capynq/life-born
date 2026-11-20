import { HALOS, SMBH } from '../../src/config'
import type { Region } from '../../src/engine/region'
import { scaledCosmic } from '../../src/features/world'
import { capActive, capState, fedOf } from '../../src/features/blackHoleJets'
import { haloRecords } from '../../src/features/halos/model'
import { cloneLedger } from '../../src/features/starLedger'
import { Kind } from '../../src/sim/bodies'
import { STELLAR_KINDS } from './types'
import { haloCatalog, boundMassOf, ventedOf } from './snapshot'
import { median } from './stats'

export interface HaloSample {
  count: number
  mass: number
  condensed: number
  offset: number
  centralTotal: number
  momentum: number
  starsEaten: number
  vented: number
  jetDust: number
  probe: CentralProbe | undefined
  centralFlagged: number
  censusFed: number
  censusTotal: number
}

interface CentralShare {
  flagged: number
  fed: number
  total: number
}

interface CentralProbe {
  hole: number
  holeMass: number
  distance: number
  radius: number
  stellar: number
  target: number
  host: number
  central: boolean
  records: number
}

interface PairRun {
  start: number
  last: number
}

export interface PairTracker {
  open: Map<string, PairRun>
  longest: number
}

function initialDarkMass(): number {
  const cosmic = scaledCosmic()
  return cosmic.dmCount * cosmic.dmMass
}

export interface Momentum {
  px: number
  py: number
  speed: number
}

export function momentumOf(region: Region): Momentum {
  const { bodies } = region
  let px = 0
  let py = 0
  let speed = 0
  for (let i = 0; i < bodies.count; i++) {
    px += bodies.mass[i] * bodies.vx[i]
    py += bodies.mass[i] * bodies.vy[i]
    speed += bodies.mass[i] * Math.hypot(bodies.vx[i], bodies.vy[i])
  }
  for (const rec of haloRecords(region)) {
    const a = bodies.indexOf(rec.anchorId)
    if (a >= 0) {
      px += rec.M * bodies.vx[a]
      py += rec.M * bodies.vy[a]
      speed += rec.M * Math.hypot(bodies.vx[a], bodies.vy[a])
    }
  }
  return { px, py, speed }
}

function heaviestHoleWithin(region: Region, x: number, y: number, radius: number): { id: number; mass: number; distance: number } | undefined {
  const { bodies } = region
  let best: { id: number; mass: number; distance: number } | undefined
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.BlackHole) {
      continue
    }
    const distance = Math.hypot(bodies.x[i] - x, bodies.y[i] - y)
    if (distance > radius) {
      continue
    }
    const mass = bodies.mass[i]
    const id = bodies.id[i]
    if (best === undefined || mass > best.mass || (mass === best.mass && id < best.id)) {
      best = { id, mass, distance }
    }
  }
  return best
}

function stellarWithin(region: Region, x: number, y: number, radius: number): number {
  const { bodies } = region
  let total = 0
  for (let i = 0; i < bodies.count; i++) {
    if (STELLAR_KINDS.includes(bodies.kind[i]) && Math.hypot(bodies.x[i] - x, bodies.y[i] - y) <= radius) {
      total += bodies.mass[i]
    }
  }
  return total
}

function centralShareOf(region: Region): CentralShare {
  if (!capActive(region)) {
    return { flagged: NaN, fed: NaN, total: NaN }
  }
  const state = capState(region)
  const { bodies } = region
  let best = -1
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.BlackHole && state.central[bodies.id[i]] === true && (best < 0 || bodies.mass[i] > bodies.mass[best])) {
      best = i
    }
  }
  const last = state.centralLog[state.centralLog.length - 1]
  const flagged = last === undefined ? NaN : last[1]
  if (best < 0) {
    return { flagged, fed: NaN, total: NaN }
  }
  const host = state.hosts[bodies.id[best]]
  return { flagged, fed: fedOf(region, bodies.id[best]) / host, total: bodies.mass[best] / host }
}

export function haloSampleOf(region: Region, p0: Momentum): HaloSample {
  const clumps = haloCatalog(region)
  const share = centralShareOf(region)
  const ledger = cloneLedger(region)
  const now = momentumOf(region)
  const offsets: number[] = []
  let central = NaN
  let bestStellar = -1
  let probe: CentralProbe | undefined
  for (const c of clumps) {
    const radius = c.rt ?? c.radius90
    const hole = heaviestHoleWithin(region, c.cx, c.cy, radius)
    const stellar = stellarWithin(region, c.cx, c.cy, radius)
    if (hole !== undefined && c.rt !== null) {
      offsets.push(hole.distance / (c.rt / HALOS.concentration))
    }
    if (stellar > bestStellar) {
      bestStellar = stellar
      central = hole === undefined || stellar === 0 ? NaN : hole.mass / stellar
      probe = hole === undefined ? undefined : centralProbeOf(region, hole, radius, stellar)
    }
  }
  return {
    count: clumps.length,
    mass: clumps.reduce((sum, c) => sum + c.mass, 0),
    condensed: boundMassOf(region) / initialDarkMass(),
    offset: median(offsets),
    centralTotal: central,
    momentum: now.speed > 0 ? Math.hypot(now.px - p0.px, now.py - p0.py) / now.speed : NaN,
    starsEaten: ledger.blackHoleAbsorbed,
    vented: ventedOf(region),
    jetDust: ledger.holeOutflowMass,
    probe,
    centralFlagged: share.flagged,
    censusFed: share.fed,
    censusTotal: share.total,
  }
}

function centralProbeOf(region: Region, hole: { id: number; mass: number; distance: number }, radius: number, stellar: number): CentralProbe {
  const state = capActive(region) ? capState(region) : undefined
  return {
    hole: hole.id,
    holeMass: hole.mass,
    distance: hole.distance,
    radius,
    stellar,
    target: state?.targets[hole.id] ?? NaN,
    host: state?.hosts[hole.id] ?? NaN,
    central: state?.central[hole.id] === true,
    records: haloRecords(region).length,
  }
}

function pairKey(a: number, b: number): string {
  return a < b ? `${a}:${b}` : `${b}:${a}`
}

function scaleAt(region: Region, x: number, y: number): number | undefined {
  const { bodies } = region
  for (const rec of haloRecords(region)) {
    const a = bodies.indexOf(rec.anchorId)
    if (a >= 0 && Math.hypot(x - bodies.x[a], y - bodies.y[a]) < rec.r_t) {
      return rec.r_t / HALOS.concentration
    }
  }
  return undefined
}

function closeRun(region: Region, tracker: PairTracker, key: string, run: PairRun): void {
  const { bodies } = region
  const alive = key.split(':').every((part) => {
    const i = bodies.indexOf(Number(part))
    return i >= 0 && bodies.kind[i] === Kind.BlackHole
  })
  if (alive) {
    tracker.longest = Math.max(tracker.longest, run.last - run.start)
  }
  tracker.open.delete(key)
}

export function trackPairs(region: Region, tracker: PairTracker): void {
  const { bodies } = region
  const holes: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.BlackHole && bodies.mass[i] > SMBH.frictionMass) {
      holes.push(i)
    }
  }
  const inRange = new Set<string>()
  for (let a = 0; a < holes.length; a++) {
    for (let b = a + 1; b < holes.length; b++) {
      const i = holes[a]
      const j = holes[b]
      const rs = scaleAt(region, (bodies.x[i] + bodies.x[j]) / 2, (bodies.y[i] + bodies.y[j]) / 2)
      if (rs === undefined || Math.hypot(bodies.x[i] - bodies.x[j], bodies.y[i] - bodies.y[j]) >= 2 * rs) {
        continue
      }
      const key = pairKey(bodies.id[i], bodies.id[j])
      inRange.add(key)
      const run = tracker.open.get(key)
      if (run === undefined) {
        tracker.open.set(key, { start: region.time, last: region.time })
      } else {
        run.last = region.time
      }
    }
  }
  for (const [key, run] of tracker.open) {
    if (!inRange.has(key)) {
      closeRun(region, tracker, key, run)
    }
  }
}

export function finishPairs(region: Region, tracker: PairTracker): void {
  for (const [key, run] of tracker.open) {
    closeRun(region, tracker, key, run)
  }
}

export function haloMetrics(samples: Map<number, HaloSample>, pairTime: number): Record<string, number> {
  const out: Record<string, number> = { 'hole-pair-time': pairTime, 'field-ms': NaN }
  for (const [t, s] of samples) {
    out[`halo-count@${t}`] = s.count
    out[`halo-mass@${t}`] = s.mass
    out[`condensed-share@${t}`] = s.condensed
    out[`central-count@${t}`] = s.centralFlagged
    out[`central-hole-fed-share@${t}`] = s.censusFed
    out[`central-census-total-share@${t}`] = s.censusTotal
    out[`central-hole-total-share@${t}`] = s.centralTotal
    out[`hole-offset@${t}`] = s.offset
    out[`stars-eaten@${t}`] = s.starsEaten
    out[`vented-to-void@${t}`] = s.vented
    out[`jet-dust@${t}`] = s.jetDust
    out[`momentum-drift@${t}`] = s.momentum
  }
  return out
}
