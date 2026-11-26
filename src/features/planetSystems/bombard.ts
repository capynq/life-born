import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { BIN_S, foldBins, hazardRow, type BombardCursor, type ImpactTier } from '../../systems/bombardment'
import type { PlanetSpec } from '../../systems/types'
import { noteImpact, noteTraits } from './events'
import { active, isLost, recordOf } from './record'
import { settleShields, shieldsOf } from './shields'
import { HOST_KINDS, type SystemRecord } from './types'

const BIN_BUDGET = 40000
const LIVE_BINS = 2
const TIER4_BIT = 8

const cursor: BombardCursor = { bin: 0, traits: 0 }
const pass = { region: undefined as Region | undefined, hostId: 0, record: undefined as SystemRecord | undefined, toBin: 0 }

function landed(planet: PlanetSpec, tier: ImpactTier, bin: number, shower: boolean): void {
  const { region, record } = pass
  if (region === undefined || record === undefined || isLost(record, planet)) {
    return
  }
  record.hit = (bin + 1) * 16 + (tier === 4 ? TIER4_BIT : 0) + planet.index
  noteImpact(region, { hostId: pass.hostId, record, planet, tier, shower, bin, traits: cursor.traits, live: bin >= pass.toBin - LIVE_BINS })
}

/* Folds the closed bins of one host, at most `budget` of them, and returns the bins stepped. A record with no cursor starts at its birth, so a save from before the schedule replays its worlds' whole history in stages; a record that never had a birth time starts at the floor rate from now. */
function advance(region: Region, hostId: number, record: SystemRecord, toBin: number, budget: number): number {
  const known = record.bornAt !== undefined
  const row = hazardRow(region.seed, record.sysId)
  cursor.bin = record.bin ?? (known ? Math.max(0, Math.floor((record.bornAt as number) / BIN_S)) : toBin)
  cursor.traits = record.traits ?? 0
  pass.region = region
  pass.hostId = hostId
  pass.record = record
  pass.toBin = toBin
  const shields = shieldsOf(record)
  const steps = row.planets.length === 0 ? 0 : foldBins(row, known ? (record.bornAt as number) : -Infinity, cursor, toBin, budget, record.showerBin ?? -1, record.never ?? 0, landed, shields?.fold ?? null)
  if (row.planets.length === 0) {
    cursor.bin = Math.max(cursor.bin, toBin)
  }
  record.bin = cursor.bin
  if (shields !== null) {
    settleShields(record, shields, cursor.bin)
  }
  const before = record.traits ?? 0
  if (cursor.traits !== before) {
    record.traits = cursor.traits
    noteTraits(region, hostId, record, before)
  }
  return steps
}

/* The hand's catch-up (powers design 2, step 2): one host's closed bins folded to now, as the 1 Hz pass folds them, so no pending bin can land after a power. */
export function catchUp(region: Region, hostId: number, record: SystemRecord): void {
  advance(region, hostId, record, Math.floor(region.time / BIN_S), BIN_BUDGET)
  pass.region = undefined
  pass.record = undefined
}

/* Impacts on rocky and icy worlds, read from the pure schedule one closed bin at a time (1 Hz). It never draws from the region's Rng and never touches a body, so the universe's state hashes stay put. */
export const bombardSystem: System = {
  id: 'planetSystems.bombard',
  phase: 'post',
  order: 28,
  rateHz: 1,
  update(region: Region): void {
    if (!active(region)) {
      return
    }
    const { bodies } = region
    const toBin = Math.floor(region.time / BIN_S)
    let budget = BIN_BUDGET
    for (let i = 0; i < bodies.count && budget > 0; i++) {
      if (!HOST_KINDS.includes(bodies.kind[i])) {
        continue
      }
      const record = recordOf(region, bodies.id[i])
      if (record !== undefined && (record.bin === undefined || record.bin < toBin)) {
        budget -= advance(region, bodies.id[i], record, toBin, budget)
      }
    }
    pass.region = undefined
    pass.record = undefined
  },
}
