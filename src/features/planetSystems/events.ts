import { ROGUE } from '../../config'
import type { Region } from '../../engine/region'
import { Kind } from '../../sim/bodies'
import { lifeTierOf, type ImpactTier } from '../../systems/bombardment'
import { engulfX } from '../../systems/engulf'
import { mergerReset, MINDS_RUNG } from '../../systems/life'
import { isPlanetLifeSlot } from '../../systems/moons'
import type { PlanetSpec } from '../../systems/types'
import { hostFacts, modeNow, stateNow } from '../life/facts'
import { impactLife, mergerLife, traitsLife } from '../life/impact'
import { mergedMoons } from '../life/moonRead'
import { rogueAbsorbed } from '../life/rogueRead'
import { touchLife } from '../life/stamp'
import { isForming, neverFields } from './forming'
import { noteLandMoved } from './landMoved'
import { active, captureHost, isRogue, ledgerOf, planetsOf, recordOf, setRecord } from './record'
import { releaseAll } from './release'
import { HOST_KINDS, NO_ROGUE, type HostState, type SystemRecord } from './types'
import { birthFields } from './barren'

/* The frame's life table is keyed by host id: a host that leaves the universe or hands its record to a remnant moves its rows at once. */
function lifeMoves(region: Region, record: SystemRecord | undefined): void {
  if ((record?.life?.length ?? 0) > 0 || (record?.moonLife?.length ?? 0) > 0) {
    touchLife(region)
  }
}

export function noteStarBorn(region: Region, id: number): void {
  const record: SystemRecord = { sysId: id, mask: 0, cut: 0, rogueIdx: NO_ROGUE, bornAt: region.time, life: [] }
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
  lifeMoves(region, light.record)
  lifeMoves(region, heavy.record)
  const starRemnant = remnantId !== null && remnantKind === Kind.Star
  const keeps = starRemnant && heavy.record !== undefined
  movedTo(region, heavy, keeps ? remnantId : -1, remnantKind, !keeps)
  movedTo(region, light, -1, -1, true)
  if (starRemnant && heavy.record !== undefined) {
    const merged: SystemRecord = { ...heavy.record, rogueIdx: NO_ROGUE, ...mergedLife(region, heavy, remnantId), ...mergedMoons(region, heavy.record, remnantId, heavy.x, heavy.y) }
    setRecord(region, remnantId, merged)
    mergerLife(region, remnantId, merged)
  }
  const guard = remnantId ?? undefined
  releaseAll(region, light, 'merger', ROGUE.mergerChance, heavy, { guard })
  if (!starRemnant) {
    releaseAll(region, heavy, 'merger', ROGUE.mergerChance, light, { guard })
  }
}

/* A star-star merger that keeps the heavy record ends every open spell of its worlds (cause merger); the merged star's worlds are then read at once (mergerLife), which opens the ones that are habitable again. A record that predates life stays so. */
function mergedLife(region: Region, heavy: HostState, remnantId: number): Partial<SystemRecord> {
  const before = heavy.record?.life
  if (before === undefined) {
    return {}
  }
  const life = mergerReset(before, region.time) ?? before
  touchLife(region)
  before.forEach((entry, k) => {
    if (entry.mode !== 0 && entry.rung > 0) {
      region.events.emit('lifeFell', { sysId: heavy.record?.sysId ?? remnantId, hostId: remnantId, index: entry.slot, from: entry.rung, to: 0, mode: entry.mode, cause: life[k].cause, x: heavy.x, y: heavy.y })
    }
  })
  return { life }
}

/* The planet slots whose life carries minds, a bit each. */
function mindsOf(record: SystemRecord): number {
  let bits = 0
  for (const entry of record.life ?? []) {
    if (isPlanetLifeSlot(entry.slot) && entry.mode !== 0 && entry.rung >= MINDS_RUNG) {
      bits |= 1 << entry.slot
    }
  }
  return bits
}

/* The civ light of a record follows its host (hostMoved): to the remnant that keeps it, or out of the universe. A record that dies with its body (`dies`) takes its worlds with it unannounced, so the event names the ones that carried minds; one that stays on a body announces its own falls when life next reads it. */
function movedTo(region: Region, host: HostState, to: number, kind: number, dies: boolean): void {
  if (host.record !== undefined) {
    region.events.emit('hostMoved', { sysId: host.record.sysId, from: host.id, to, kind: to < 0 ? -1 : kind, minds: dies ? mindsOf(host.record) : 0 })
  }
}

export function noteStarDeath(region: Region, host: HostState, remnantId: number, remnantKind: number): void {
  if (!active(region) || host.record === undefined) {
    return
  }
  const { record } = host
  lifeMoves(region, record)
  const handedOn = remnantKind === Kind.WhiteDwarf || remnantKind === Kind.Star
  movedTo(region, host, remnantId, remnantKind, !handedOn && region.bodies.indexOf(host.id) < 0)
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
  lifeMoves(region, host.record)
  movedTo(region, host, -1, -1, true)
  releaseAll(region, host, 'supernova', ROGUE.supernovaChance, null, { unbindMass: host.mass })
}

export function noteAbsorption(region: Region, keep: number, victim: number): void {
  if (!active(region)) {
    return
  }
  const { bodies } = region
  if (isRogue(bodies, victim)) {
    rogueAbsorbed(region, victim, recordOf(region, bodies.id[victim]))
    ledgerOf(region).rogueAbsorbed++
    region.events.emit('rogueAbsorbed', { rogueId: bodies.id[victim], byId: bodies.id[keep], x: bodies.x[victim], y: bodies.y[victim] })
    return
  }
  if (!HOST_KINDS.includes(bodies.kind[victim])) {
    return
  }
  const host = captureHost(region, victim)
  lifeMoves(region, host.record)
  movedTo(region, host, -1, -1, true)
  if (bodies.kind[keep] === Kind.BlackHole) {
    releaseAll(region, host, 'swallowed', ROGUE.swallowChance, null, { guard: bodies.id[keep] })
  } else {
    releaseAll(region, host, 'merger', ROGUE.mergerChance, null, { guard: bodies.id[keep] })
  }
}

export function noteTraits(region: Region, hostId: number, record: SystemRecord, before: number): void {
  traitsLife(region, hostId, record, before)
  if ((record.traits ?? 0) !== before) {
    noteLandMoved(region, hostId)
  }
}

export interface ImpactHit {
  hostId: number
  record: SystemRecord
  planet: PlanetSpec
  tier: ImpactTier
  shower: boolean
  bin: number
  traits: number
  live: boolean
}

/* The hook life reads (LB-7): every tier 3 or 4 hit on a formed world that is still there comes here once, base stream and showers alike, with `traits` as the world stood before the hit. It counts the hit, gives life the tier it should feel from life's own reading of the world (an under-ice world, companion included, takes a tier 3 as nothing and a tier 4 as tier 3; LB-112) and, for a live bin, emits `planetImpact` with that tier. Replayed bins of an old save are counted, not announced. */
export function noteImpact(region: Region, hit: ImpactHit): void {
  const ledger = ledgerOf(region)
  ledger.impacts = (ledger.impacts ?? 0) + 1
  ledger.sterilising = (ledger.sterilising ?? 0) + (hit.tier === 4 ? 1 : 0)
  ledger.showers = (ledger.showers ?? 0) + (hit.shower ? 1 : 0)
  const { bodies } = region
  const host = bodies.indexOf(hit.hostId)
  const facts = host < 0 ? undefined : hostFacts(region, host, hit.record, hit.traits)
  const lifeTier: 0 | ImpactTier = lifeTierOf(hit.tier, facts !== undefined && modeNow(stateNow(facts, hit.planet)) === 2)
  impactLife(region, hit.hostId, hit.record, hit.planet, lifeTier, hit.bin, facts)
  if (!hit.live || host < 0) {
    return
  }
  region.events.emit('planetImpact', {
    sysId: hit.record.sysId,
    hostId: hit.hostId,
    index: hit.planet.index,
    tier: hit.tier,
    lifeTier,
    shower: hit.shower,
    bin: hit.bin,
    x: bodies.x[host],
    y: bodies.y[host],
  })
}
