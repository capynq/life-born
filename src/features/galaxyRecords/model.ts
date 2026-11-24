import type { Region } from '../../engine/region'

export const GALAXY_RECORDS_ID = 'galaxyRecords'
export const NO_GALAXY = -1

export interface GalaxyMerge {
  key: number
  time: number
  stars: number
  peakStars: number
}

/* One galaxy per halo. The key is the halo uid: it stays while the halo lives, and when two halos merge the heavier keeps it and the lighter key ends in the survivor's mergedFrom. Times are epoch seconds, -1 for not yet. */
export interface GalaxyRecord {
  key: number
  stars: number
  remnants: number
  holes: number
  stellarMass: number
  peakStars: number
  members: number[]
  since: number
  establishedAt: number
  bigAt: number
  mergedFrom: GalaxyMerge[]
}

export interface GalaxyRecordState {
  records: GalaxyRecord[]
  successor: Record<number, number>
}

export function emptyGalaxyRecordState(): GalaxyRecordState {
  return { records: [], successor: {} }
}

export function galaxyRecordState(region: Region): GalaxyRecordState {
  return region.state<GalaxyRecordState>(GALAXY_RECORDS_ID, emptyGalaxyRecordState)
}

export function galaxyRecords(region: Region): readonly GalaxyRecord[] {
  if (!Object.hasOwn(region.featureState, GALAXY_RECORDS_ID)) {
    return []
  }
  return galaxyRecordState(region).records
}

export function freshRecord(key: number): GalaxyRecord {
  return { key, stars: 0, remnants: 0, holes: 0, stellarMass: 0, peakStars: 0, members: [], since: -1, establishedAt: -1, bigAt: -1, mergedFrom: [] }
}

/* The live key a key now lives on: itself while its record exists, else the galaxy it merged into, followed through later mergers; NO_GALAXY when the chain ends nowhere. */
export function liveKeyOf(state: GalaxyRecordState, key: number): number {
  const live = new Set(state.records.map((rec) => rec.key))
  let at = key
  for (let hops = 0; hops <= state.records.length + Object.keys(state.successor).length; hops++) {
    if (live.has(at)) {
      return at
    }
    const next = state.successor[at]
    if (next === undefined || next === NO_GALAXY) {
      return NO_GALAXY
    }
    at = next
  }
  return NO_GALAXY
}

/* FNV-1a over the canonical JSON of the records and the successor map, for determinism checks and headless readouts. */
export function galaxyRecordDigest(state: GalaxyRecordState): string {
  const successor = Object.keys(state.successor)
    .map(Number)
    .sort((a, b) => a - b)
    .map((key) => [key, state.successor[key]])
  const text = JSON.stringify([state.records, successor])
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}
