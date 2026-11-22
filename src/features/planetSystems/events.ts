import { ROGUE } from '../../config'
import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { engulfX } from '../../systems/engulf'
import { formingOn, isForming, neverFields } from './forming'
import { active, captureHost, isRogue, ledgerOf, planetsOf, setRecord } from './record'
import { releaseAll } from './release'
import { HOST_KINDS, NO_ROGUE, type HostState, type SystemRecord } from './types'
import { birthFields } from './barren'

export function noteStarBorn(region: Region, id: number): void {
  const record: SystemRecord = { sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE, ...(formingOn(region) ? { bornAt: region.time } : {}) }
  setRecord(region, id, { ...record, ...birthFields(region, id, record) })
}

export function noteStarStarMerger(
  region: Region,
  heavy: HostState,
  light: HostState,
  remnantId: number | null,
  remnantKind: number,
): void {
  if (!active(region)) {
    return
  }
  const starRemnant = remnantId !== null && remnantKind === Kind.Star
  if (starRemnant && heavy.record !== undefined) {
    setRecord(region, remnantId, { ...heavy.record, rogueIdx: NO_ROGUE })
  }
  const guard = remnantId ?? undefined
  releaseAll(region, light, 'merger', ROGUE.mergerChance, heavy, { guard })
  if (!starRemnant) {
    releaseAll(region, heavy, 'merger', ROGUE.mergerChance, light, { guard })
  }
}

export function noteStarDeath(region: Region, host: HostState, remnantId: number, remnantKind: number): void {
  if (!active(region) || host.record === undefined) {
    return
  }
  const { record } = host
  if (remnantKind !== Kind.WhiteDwarf) {
    const remnantMass = region.bodies.mass[region.bodies.indexOf(remnantId)]
    releaseAll(region, host, 'supernova', ROGUE.supernovaChance, null, { guard: remnantId, unbindMass: remnantMass })
    return
  }
  const cut = Math.max(record.cut, engulfX(host.mass))
  const ledger = ledgerOf(region)
  const inside = planetsOf(region, record).filter((planet) => planet.x < cut && (record.mask & (1 << planet.index)) === 0)
  ledger.engulfed += inside.filter((planet) => planet.x >= record.cut && !isForming(region, record, planet)).length
  const never = inside.reduce((bits, planet) => (isForming(region, record, planet) ? bits | (1 << planet.index) : bits), 0)
  setRecord(region, remnantId, { ...record, cut, ...neverFields(record, never) })
}

export function noteRemnantExplosion(region: Region, host: HostState): void {
  if (!active(region) || host.record === undefined) {
    return
  }
  releaseAll(region, host, 'supernova', ROGUE.supernovaChance, null, { unbindMass: host.mass })
}

export function noteAbsorption(region: Region, keep: number, victim: number): void {
  if (!active(region)) {
    return
  }
  const { bodies } = region
  if (isRogue(bodies, victim)) {
    ledgerOf(region).rogueAbsorbed++
    region.events.emit('rogueAbsorbed', { rogueId: bodies.id[victim], byId: bodies.id[keep], x: bodies.x[victim], y: bodies.y[victim] })
    return
  }
  if (!HOST_KINDS.includes(bodies.kind[victim])) {
    return
  }
  const host = captureHost(region, victim)
  if (bodies.kind[keep] === Kind.BlackHole) {
    releaseAll(region, host, 'swallowed', ROGUE.swallowChance, null, { guard: bodies.id[keep] })
  } else {
    releaseAll(region, host, 'merger', ROGUE.mergerChance, null, { guard: bodies.id[keep] })
  }
}
