import type { Region } from '../../engine/region'
import { Flag, type Bodies } from '../../sim/bodies'
import { hash32, Rng } from '../../sim/rng'
import { starSystemSeed, systemOfStar } from '../../systems/seed'
import type { PlanetSpec } from '../../systems/types'
import { RNG_SALT, STATE_KEY, SYSTEM_COMPONENT, type HostState, type PlanetLedger, type SystemRecord } from './types'

export function ledgerOf(region: Region): PlanetLedger {
  return region.state<PlanetLedger>(STATE_KEY, () => ({
    stripped: { pass: 0, supernova: 0, merger: 0, swallowed: 0 },
    destroyed: 0,
    engulfed: 0,
    rogueSpawned: 0,
    rogueAbsorbed: 0,
    capHits: 0,
    rng: hash32(region.seed, RNG_SALT),
  }))
}

export function active(region: Region): boolean {
  return region.hasComponent(SYSTEM_COMPONENT)
}

export function recordOf(region: Region, id: number): SystemRecord | undefined {
  if (!active(region)) {
    return undefined
  }
  return region.component<SystemRecord>(SYSTEM_COMPONENT).get(id)
}

export function setRecord(region: Region, id: number, record: SystemRecord): void {
  if (active(region)) {
    region.component<SystemRecord>(SYSTEM_COMPONENT).set(id, record)
  }
}

export function draw(region: Region): number {
  const ledger = ledgerOf(region)
  const rng = new Rng(ledger.rng)
  const u = rng.next()
  ledger.rng = rng.getState()
  return u
}

export function isRogue(bodies: Bodies, index: number): boolean {
  return (bodies.flags[index] & Flag.Rogue) !== 0
}

export function rogueCount(region: Region): number {
  const { bodies } = region
  let n = 0
  for (let i = 0; i < bodies.count; i++) {
    if (isRogue(bodies, i)) {
      n++
    }
  }
  return n
}

export function captureHost(region: Region, index: number): HostState {
  const { bodies } = region
  const id = bodies.id[index]
  return {
    id,
    kind: bodies.kind[index],
    x: bodies.x[index],
    y: bodies.y[index],
    vx: bodies.vx[index],
    vy: bodies.vy[index],
    mass: bodies.mass[index],
    record: recordOf(region, id),
  }
}

export function planetsOf(region: Region, record: SystemRecord): PlanetSpec[] {
  const planets = systemOfStar(region.seed, record.sysId).planets
  const hidden = record.hidden ?? 0
  if (hidden === 0) {
    return planets
  }
  return planets.filter((planet) => ((hidden >>> planet.index) & 1) === 0)
}

const OUTER_ORBIT_CAP = 16384
const outerOrbit = new Map<number, number>()

/* The widest planet orbit of a system, kept per system seed (the key generateSystem caches by), so a strip pass can rule a host out without building its spec. */
export function outermostOrbit(region: Region, sysId: number): number {
  const key = starSystemSeed(region.seed, sysId) >>> 0
  let widest = outerOrbit.get(key)
  if (widest === undefined) {
    widest = -Infinity
    for (const planet of systemOfStar(region.seed, sysId).planets) {
      widest = Math.max(widest, planet.x)
    }
    if (outerOrbit.size >= OUTER_ORBIT_CAP) {
      outerOrbit.clear()
    }
    outerOrbit.set(key, widest)
  }
  return widest
}

export function hideOrbits(region: Region, id: number, hidden: number): void {
  const record = recordOf(region, id)
  if (record !== undefined && hidden !== 0) {
    setRecord(region, id, { ...record, hidden: (record.hidden ?? 0) | hidden, mask: (record.mask | hidden) >>> 0 })
  }
}

export function markScorched(region: Region, id: number, time: number): void {
  const record = recordOf(region, id)
  if (record !== undefined) {
    setRecord(region, id, { ...record, scorchedAt: time })
  }
}

export function retireSystem(region: Region, id: number): void {
  const record = recordOf(region, id)
  if (record !== undefined) {
    setRecord(region, id, { ...record, mask: 0xffffffff })
  }
}

export function isLost(record: SystemRecord, planet: PlanetSpec): boolean {
  return (record.mask & (1 << planet.index)) !== 0 || planet.x < record.cut
}
