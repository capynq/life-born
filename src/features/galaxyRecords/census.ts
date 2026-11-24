import { GALAXY_RECORDS } from '../../config'
import type { Region } from '../../engine/region'
import type { System } from '../../engine/systems'
import { Kind } from '../../sim/bodies'
import { haloRecords, type HaloRecord } from '../halos/model'
import { NO_OWNER, ownersOf } from '../halos/owner'
import { freshRecord, galaxyRecordState, NO_GALAXY, type GalaxyRecord } from './model'

const TIME_EPSILON = 1e-6

interface Tally {
  stars: number
  remnants: number
  holes: number
  stellarMass: number
  members: number[]
}

export function isGalaxyMember(kind: number): boolean {
  return kind === Kind.Star || kind === Kind.WhiteDwarf || kind === Kind.NeutronStar || kind === Kind.BlackHole
}

function tallyOwners(region: Region, owners: Int32Array, count: number): Tally[] {
  const { bodies } = region
  const tallies: Tally[] = Array.from({ length: count }, () => ({ stars: 0, remnants: 0, holes: 0, stellarMass: 0, members: [] }))
  for (let i = 0; i < bodies.count; i++) {
    const k = owners[i]
    if (k === NO_OWNER) {
      continue
    }
    const tally = tallies[k]
    const kind = bodies.kind[i]
    tally.members.push(bodies.id[i])
    if (kind === Kind.BlackHole) {
      tally.holes++
      continue
    }
    if (kind === Kind.Star) {
      tally.stars++
    } else {
      tally.remnants++
    }
    tally.stellarMass += bodies.mass[i]
  }
  return tallies
}

/* A run of minStars stars that is already there when a record first appears counts from its halo's birth, so a save made before records existed settles its galaxies on the first pass. */
function settle(rec: GalaxyRecord, tally: Tally, time: number, runStart: number): void {
  rec.stars = tally.stars
  rec.remnants = tally.remnants
  rec.holes = tally.holes
  rec.stellarMass = tally.stellarMass
  rec.members = tally.members.sort((a, b) => a - b)
  rec.peakStars = Math.max(rec.peakStars, rec.stars)
  if (rec.stars >= GALAXY_RECORDS.minStars) {
    if (rec.since < 0) {
      rec.since = runStart
    }
    if (rec.establishedAt < 0 && time - rec.since + TIME_EPSILON >= GALAXY_RECORDS.holdSeconds) {
      rec.establishedAt = time
    }
  } else {
    rec.since = -1
  }
  if (rec.bigAt < 0 && rec.establishedAt >= 0 && rec.stars >= GALAXY_RECORDS.bigStars) {
    rec.bigAt = time
  }
}

/* Mergers a halo went through before its record existed (a save made before records) still point their keys at it. */
function adoptHaloLineage(successor: Record<number, number>, halo: HaloRecord): void {
  for (const merge of halo.mergedFrom) {
    if (!Object.hasOwn(successor, merge.uid)) {
      successor[merge.uid] = halo.uid
    }
  }
}

export function runGalaxyRecords(region: Region): void {
  const state = galaxyRecordState(region)
  const halos = haloRecords(region)
  const time = region.epochTime()
  const tallies = tallyOwners(region, ownersOf(region, halos, GALAXY_RECORDS.reach, isGalaxyMember), halos.length)
  const known = new Map(state.records.map((rec) => [rec.key, rec]))
  state.records = halos.map((halo, k) => {
    const prior = known.get(halo.uid)
    known.delete(halo.uid)
    const rec = prior ?? freshRecord(halo.uid)
    const runStart = prior === undefined && Number.isFinite(halo.bornAt) ? Math.min(time, halo.bornAt) : time
    if (prior === undefined) {
      adoptHaloLineage(state.successor, halo)
    }
    settle(rec, tallies[k], time, runStart)
    return rec
  })
  for (const key of known.keys()) {
    if (!Object.hasOwn(state.successor, key)) {
      state.successor[key] = NO_GALAXY
    }
  }
}

/* The heavier halo keeps its key; the lighter record ends and its key points at the survivor. */
export function noteHaloMerge(region: Region, keepUid: number, lostUid: number): void {
  const state = galaxyRecordState(region)
  state.successor[lostUid] = keepUid
  const lost = state.records.find((rec) => rec.key === lostUid)
  if (lost === undefined) {
    return
  }
  let keep = state.records.find((rec) => rec.key === keepUid)
  if (keep === undefined) {
    keep = freshRecord(keepUid)
    state.records.push(keep)
  }
  keep.mergedFrom.push({ key: lostUid, time: region.epochTime(), stars: lost.stars, peakStars: lost.peakStars })
  state.records = state.records.filter((rec) => rec !== lost)
}

export const galaxyRecordsSystem: System = {
  id: 'galaxyRecords.census',
  phase: 'pre',
  order: -8,
  rateHz: GALAXY_RECORDS.rateHz,
  update(region: Region): void {
    runGalaxyRecords(region)
  },
}
