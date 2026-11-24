import { summarize, type GalaxySource, type Summary } from './cluster'
import { Kind } from '../sim/bodies'
import { identityOf, type Identity } from './names'
import { nearestHalo, type HaloHint } from './haloRows'
import { shapeOf, sizeClassOf } from './morphology'
import { haloKey, type Candidate, type HeldJoin } from './trackerMatch'
import type { TrackerStore } from './trackerState'
import { HALO_NAME_LIMIT, MERGE_MIN_AGE_RUNS, MERGE_MIN_AGE_S, MERGE_MIN_MEMBERS, MERGE_QUIET_RUNS, MERGE_QUIET_S, type Galaxy } from './trackerTypes'

export function identityFor(s: TrackerStore, summary: Summary, ci: number, owners: ReadonlyMap<number, number>, halos: readonly HaloHint[]): Identity {
  const hint = nearestHalo(summary.cx, summary.cy, halos)
  if (hint === undefined || owners.get(hint.uid) !== ci) {
    return identityOf(s.worldSeed, summary.anchorId)
  }
  return s.haloNames.get(hint.uid) ?? identityOf(s.worldSeed, haloKey(hint.uid))
}

export function bindHalos(s: TrackerStore, halos: readonly HaloHint[]): void {
  s.covering = new Map()
  const largest = new Map<number, Galaxy>()
  for (const g of s.galaxies) {
    const hint = nearestHalo(g.cx, g.cy, halos)
    if (hint === undefined) {
      continue
    }
    s.covering.set(g.uid, hint.uid)
    const current = largest.get(hint.uid)
    if (current === undefined || g.count > current.count || (g.count === current.count && g.uid < current.uid)) {
      largest.set(hint.uid, g)
    }
  }
  for (const [haloUid, g] of largest) {
    nameHalo(s, haloUid, g.name, g.tag)
  }
}

function nameHalo(s: TrackerStore, uid: number, name: string, tag: string): void {
  s.haloNames.delete(uid)
  s.haloNames.set(uid, { name, tag })
  while (s.haloNames.size > HALO_NAME_LIMIT) {
    const oldest = s.haloNames.keys().next()
    if (oldest.done === true) {
      break
    }
    s.haloNames.delete(oldest.value)
  }
}

export function joinOf(s: TrackerStore, winner: Galaxy, absorbed: Galaxy, time: number): HeldJoin {
  return {
    winnerUid: winner.uid,
    into: winner.name,
    absorbed,
    major: isMajorJoin(s, winner, absorbed, time),
    quietSince: time,
    quietRun: s.run,
  }
}

export function prune(s: TrackerStore): void {
  const keep = new Set<number>(s.galaxies.map((g) => g.uid))
  for (const j of s.held) {
    keep.add(j.winnerUid)
    keep.add(j.absorbed.uid)
  }
  for (const uid of s.born.keys()) {
    if (!keep.has(uid)) {
      s.born.delete(uid)
    }
  }
  for (const uid of s.firstBirth.keys()) {
    if (!keep.has(uid)) {
      s.firstBirth.delete(uid)
    }
  }
  for (const uid of s.loud) {
    if (!keep.has(uid)) {
      s.loud.delete(uid)
    }
  }
  for (const uid of s.initial) {
    if (!keep.has(uid)) {
      s.initial.delete(uid)
    }
  }
  for (const uid of s.autoNames.keys()) {
    if (!keep.has(uid)) {
      s.autoNames.delete(uid)
    }
  }
}

export function galaxyOf(c: Candidate, uid: number, name: string, tag: string): Galaxy {
  return {
    uid,
    name,
    tag,
    anchorId: c.summary.anchorId,
    count: c.ids.length,
    members: c.members,
    cx: c.summary.cx,
    cy: c.summary.cy,
    vx: c.summary.vx,
    vy: c.summary.vy,
    stellarMass: c.summary.stellarMass,
    stars: c.summary.stars,
    whiteDwarfs: c.summary.whiteDwarfs,
    neutronStars: c.summary.neutronStars,
    blackHoles: c.summary.blackHoles,
    radius: c.summary.radius,
    morph: c.shape.morph,
    vOverSigma: c.shape.vOverSigma,
    oneWay: c.shape.oneWay,
    bar: c.shape.bar,
    spiral: c.shape.spiral,
    barNoise: c.shape.barNoise,
    spiralNoise: c.shape.spiralNoise,
    axisRatio: c.shape.axisRatio,
    size: sizeClassOf(c.ids.length),
    young: c.young,
  }
}

export function lived(s: TrackerStore, uid: number, time: number, seconds: number, runs: number): boolean {
  const birth = s.born.get(uid)
  if (birth === undefined) {
    return false
  }
  return Math.max(0, time - birth.time) >= seconds && s.run - birth.run >= runs
}

export function quiet(s: TrackerStore, join: HeldJoin, time: number): boolean {
  return Math.max(0, time - join.quietSince) >= MERGE_QUIET_S && s.run - join.quietRun >= MERGE_QUIET_RUNS
}

export function isMajorJoin(s: TrackerStore, winner: Galaxy, absorbed: Galaxy, time: number): boolean {
  return (
    winner.count >= MERGE_MIN_MEMBERS &&
    absorbed.count >= MERGE_MIN_MEMBERS &&
    lived(s, winner.uid, time, MERGE_MIN_AGE_S, MERGE_MIN_AGE_RUNS) &&
    lived(s, absorbed.uid, time, MERGE_MIN_AGE_S, MERGE_MIN_AGE_RUNS)
  )
}

export function candidateOf(source: GalaxySource, members: number[], span = 0): Candidate {
  const summary = summarize(source, members)
  const shape = shapeOf(source, members, summary.cx, summary.cy, summary.vx, summary.vy)
  let oldest = Number.NEGATIVE_INFINITY
  let young = 0
  for (const i of members) {
    if (source.kind[i] !== Kind.Star) {
      continue
    }
    oldest = Math.max(oldest, source.age[i])
    if (source.age[i] <= span) {
      young++
    }
  }
  return { ids: summary.ids, members: new Set(summary.ids), summary, shape, oldest, young }
}
