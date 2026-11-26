import type { Region } from '../../engine/region'
import { BIN_S } from '../../systems/bombardment'
import { LIFE_CAUSE, lifeImpact } from '../../systems/life'
import type { PlanetSpec } from '../../systems/types'
import type { SystemRecord } from '../planetSystems/types'
import { hostFacts, type HostFacts } from './facts'
import { readMoonsOf } from './moonRead'
import { readHost } from './read'
import { touchLife } from './stamp'

const lifeOn = (region: Region, record: SystemRecord): boolean => record.life !== undefined && region.installed.includes('life')

/* One tier 3 or 4 hit as the world's life feels it, applied when LB-65's schedule folds the hit (the hook in noteImpact). The host is read first, at the end of the hit's bin, on `facts` built with the traits the hit found (in the middle of a bombard pass they are ahead of the record's, which the read takes as the ones it last saw), so the ladder is banked to the hit and the entry exists; `lifeTier` is what noteImpact worked out from the world's mode (under ice a tier 3 does nothing and a tier 4 acts as tier 3, lifeTierOf). A hit whose bin closed before the slot's spell began is skipped, as in the back-fill. A record that predates life has no entries yet; its back-fill replays the hits itself. A fall below the rung it stood on is announced (lifeFell) when the host is still there. */
export function impactLife(region: Region, hostId: number, record: SystemRecord, planet: PlanetSpec, lifeTier: 0 | 3 | 4, bin: number, facts: HostFacts | undefined): void {
  if (lifeTier === 0 || !lifeOn(region, record)) {
    return
  }
  if (facts !== undefined) {
    readHost(region, facts, Math.min(region.time, bin + BIN_S), record.traits ?? 0)
  }
  const life = record.life ?? []
  const k = life.findIndex((entry) => entry.slot === planet.index)
  if (k < 0 || life[k].since >= bin + BIN_S) {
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

function readNow(region: Region, hostId: number, record: SystemRecord, seen: number, seenClimate?: number): void {
  const host = region.bodies.indexOf(hostId)
  const facts = host < 0 || !lifeOn(region, record) ? undefined : hostFacts(region, host, record)
  if (facts !== undefined) {
    readHost(region, facts, region.time, seen, seenClimate)
  }
}

/* A bombard pass changed the host's traits from `before` (a world got wet, or lost its air): its worlds are read now, so a spell that the flip opened or ended is timed to the pass and not to the next read on the grid, and one it ended is blamed on the hit. */
export function traitsLife(region: Region, hostId: number, record: SystemRecord, before: number): void {
  readNow(region, hostId, record, before)
}

/* Your hand nudged the host's climate word from `before` (LB-8, powers design 2.3), its worlds already read at now under the old word: they are read again at the same time, so a spell the nudge opens or ends does so exactly at the nudge, and one it ends is blamed on your hand. */
export function climateLife(region: Region, hostId: number, record: SystemRecord, before: number): void {
  readNow(region, hostId, record, record.traits ?? 0, before)
}

/* A star-star merger handed the heavy record to the merged star with every spell ended (mergerReset, mergedMoons): its worlds and then its moons are read now, so a world the merged star keeps habitable opens its new spell at the merger and not at the next read on the grid. */
export function mergerLife(region: Region, hostId: number, record: SystemRecord): void {
  readNow(region, hostId, record, record.traits ?? 0)
  const host = region.bodies.indexOf(hostId)
  if (host >= 0 && lifeOn(region, record)) {
    readMoonsOf(region, host, record, region.time, undefined)
  }
}
