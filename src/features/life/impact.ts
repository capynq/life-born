import type { Region } from '../../engine/region'
import { BIN_S } from '../../systems/bombardment'
import { LIFE_CAUSE, lifeImpact } from '../../systems/life'
import type { PlanetSpec } from '../../systems/types'
import type { SystemRecord } from '../planetSystems/types'
import { hostFacts } from './facts'
import { readHost } from './read'
import { touchLife } from './stamp'

const lifeOn = (region: Region, record: SystemRecord): boolean => record.life !== undefined && region.installed.includes('life')

/* Reads the host at `at` (the world's ladders banked and its mode seen up to then) for the hook that follows; `traits` are the ones in force then, which in the middle of a bombard pass are not yet the record's. */
function readAt(region: Region, hostId: number, record: SystemRecord, at: number, traits: number): void {
  const host = region.bodies.indexOf(hostId)
  const facts = host < 0 ? undefined : hostFacts(region, host, record, traits)
  if (facts !== undefined) {
    readHost(region, facts, at)
  }
}

/* One tier 3 or 4 hit as the world's life feels it, applied when LB-65's schedule folds the hit (the hook in noteImpact). The host is read first, at the end of the hit's bin and with the traits the hit found, so the ladder is banked to the hit and the entry exists; `lifeTier` is what noteImpact worked out for the world (under ice a tier 3 does nothing and a tier 4 acts as tier 3, lifeTierOf). A record that predates life has no entries yet; its back-fill replays the hits itself. A fall below the rung it stood on is announced (lifeFell) when the host is still there. */
export function impactLife(region: Region, hostId: number, record: SystemRecord, planet: PlanetSpec, lifeTier: 0 | 3 | 4, bin: number, traits: number): void {
  if (lifeTier === 0 || !lifeOn(region, record)) {
    return
  }
  readAt(region, hostId, record, Math.min(region.time, bin + BIN_S), traits)
  const life = record.life ?? []
  const k = life.findIndex((entry) => entry.slot === planet.index)
  if (k < 0) {
    return
  }
  const entry = life[k]
  const next = lifeImpact(entry, { seed: region.seed, sysId: record.sysId }, lifeTier, bin)
  if (next === entry) {
    return
  }
  record.life = life.map((candidate, j) => (j === k ? next : candidate))
  touchLife(region)
  const host = region.bodies.indexOf(hostId)
  if (next.rung < entry.rung && host >= 0) {
    region.events.emit('lifeFell', { sysId: record.sysId, hostId, index: planet.index, from: entry.rung, to: next.rung, mode: entry.mode, cause: LIFE_CAUSE.impact, x: region.bodies.x[host], y: region.bodies.y[host] })
  }
}

/* A bombard pass changed the host's traits (a world got wet, or lost its air): its worlds are read now, so a spell that the flip opened or ended is timed to the pass and not to the next read on the grid. */
export function traitsLife(region: Region, hostId: number, record: SystemRecord): void {
  if (lifeOn(region, record)) {
    readAt(region, hostId, record, region.time, record.traits ?? 0)
  }
}
