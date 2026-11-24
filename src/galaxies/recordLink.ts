import { GALAXY_RECORDS } from '../config'
import { NO_OWNER, ownerAt, type HaloAnchors } from '../features/halos/owner'
import type { GalaxyRow } from '../features/galaxyRecords/frame'
import { isStellar, type GalaxySource } from './cluster'
import type { HaloHint } from './haloRows'
import type { Galaxy } from './trackerTypes'

export const NO_KEY = -1
export const LINK_SHARE = 0.5
export const BIG_BY_EPOCH_S = 1800

export interface KeyVote {
  key: number
  held: number
}

function anchorsOf(hints: readonly HaloHint[]): { anchors: HaloAnchors; uids: number[] } {
  const sorted = hints.filter((h) => h.rt !== undefined && h.rt > 0).sort((a, b) => a.uid - b.uid)
  return {
    anchors: {
      count: sorted.length,
      x: Float64Array.from(sorted, (h) => h.x),
      y: Float64Array.from(sorted, (h) => h.y),
      rt: Float64Array.from(sorted, (h) => h.rt ?? 0),
    },
    uids: sorted.map((h) => h.uid),
  }
}

/* The halo uid that owns each stellar body of the frame (NO_KEY outside every halo), by the sim's own rule on the halo rows the frame carries. */
export function ownerKeysOf(source: GalaxySource, hints: readonly HaloHint[]): Map<number, number> {
  const { anchors, uids } = anchorsOf(hints)
  const size = source.period ?? 0
  const owners = new Map<number, number>()
  for (let i = 0; i < source.count; i++) {
    if (isStellar(source.kind[i])) {
      const k = ownerAt(anchors, source.x[i], source.y[i], size, GALAXY_RECORDS.reach)
      owners.set(source.id[i], k === NO_OWNER ? NO_KEY : uids[k])
    }
  }
  return owners
}

/* The record key that holds at least half of a galaxy's stellar members, among the keys that have a record now; a galaxy with no such key has no vote. */
export function votesOf(galaxies: readonly Galaxy[], owners: ReadonlyMap<number, number>, keys: ReadonlySet<number>): Map<number, KeyVote> {
  const votes = new Map<number, KeyVote>()
  for (const g of galaxies) {
    const tally = new Map<number, number>()
    let total = 0
    for (const id of g.members) {
      const key = owners.get(id)
      if (key !== undefined) {
        total++
        tally.set(key, (tally.get(key) ?? 0) + 1)
      }
    }
    let best: KeyVote | undefined
    for (const [key, held] of tally) {
      if (best === undefined || held > best.held || (held === best.held && key < best.key)) {
        best = { key, held }
      }
    }
    if (best !== undefined && best.key !== NO_KEY && keys.has(best.key) && best.held >= LINK_SHARE * total) {
      votes.set(g.uid, best)
    }
  }
  return votes
}

/* The live key a key now lives on: itself while its record exists, else the galaxy it merged into, followed through later mergers; NO_KEY when the chain ends nowhere. */
export function resolveKey(merged: ReadonlyMap<number, number>, live: ReadonlySet<number>, key: number): number {
  let at = key
  for (let hops = 0; hops <= merged.size; hops++) {
    if (live.has(at)) {
      return at
    }
    const next = merged.get(at)
    if (next === undefined || next === NO_KEY) {
      return NO_KEY
    }
    at = next
  }
  return NO_KEY
}

/* LB-7's "big": the record held 80 stars by 30 game-min (bigAt, sticky) and is still among the live rows. */
export function isBigRecord(row: Pick<GalaxyRow, 'bigAt'>, byEpochS: number = BIG_BY_EPOCH_S): boolean {
  return row.bigAt >= 0 && row.bigAt <= byEpochS
}
