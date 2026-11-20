import type { Region } from '../../src/engine/region'
import { dustCap, dustCount } from '../../src/features/dustCap'
import { scaledCosmic } from '../../src/features/world'
import { capActive, capState } from '../../src/features/blackHoleJets'
import { enclosedFraction, HALOS_FEATURE_ID, haloRecords, type HaloRecord } from '../../src/features/halos/model'
import { type StarLedger } from '../../src/features/starLedger'
import { Kind } from '../../src/sim/bodies'
import { friendsOfFriends, halos, spacingOf, type Halo } from '../../src/sim/fof'
import { SNAP_SECONDS, HALO_MIN_MEMBERS, HALO_LINKING, type Clump, type Snapshot, type KindMass, STELLAR_KINDS, type HoleStats, type SeedResult } from './types'
import { quantile } from './stats'

export const CHECKPOINT_SECONDS = 600

export function countKind(region: Region, kind: number): number {
  const { bodies } = region
  let n = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === kind) {
      n++
    }
  }
  return n
}

function galaxyStats(region: Region, found: Clump[], kinds: readonly number[]): { largest: number; inHalos: number } {
  const { bodies } = region
  const perHalo = found.map(() => 0)
  let stars = 0
  let inside = 0
  for (let i = 0; i < bodies.count; i++) {
    if (!kinds.includes(bodies.kind[i])) {
      continue
    }
    stars++
    let hit = false
    found.forEach((h, k) => {
      if (Math.hypot(bodies.x[i] - h.cx, bodies.y[i] - h.cy) < h.radius90) {
        perHalo[k]++
        hit = true
      }
    })
    if (hit) {
      inside++
    }
  }
  return {
    largest: perHalo.reduce((best, n) => Math.max(best, n), 0),
    inHalos: stars === 0 ? 0 : inside / stars,
  }
}

function inAnyHalo(found: Clump[], x: number, y: number): boolean {
  return found.some((h) => Math.hypot(x - h.cx, y - h.cy) < h.radius90)
}

function gasInHalos(region: Region, found: Clump[]): number {
  const { bodies } = region
  let total = 0
  let inside = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Dust) {
      continue
    }
    total++
    if (inAnyHalo(found, bodies.x[i], bodies.y[i])) {
      inside++
    }
  }
  return total === 0 ? 0 : inside / total
}

export function massByKind(region: Region): KindMass {
  const { bodies } = region
  const totals: KindMass = { dust: 0, star: 0, bh: 0, compact: 0, dm: 0 }
  for (let i = 0; i < bodies.count; i++) {
    const kind = bodies.kind[i]
    if (kind === Kind.Dust) {
      totals.dust += bodies.mass[i]
    } else if (kind === Kind.Star) {
      totals.star += bodies.mass[i]
    } else if (kind === Kind.BlackHole) {
      totals.bh += bodies.mass[i]
    } else if (kind === Kind.WhiteDwarf || kind === Kind.NeutronStar) {
      totals.compact += bodies.mass[i]
    } else if (kind === Kind.DarkMatter) {
      totals.dm += bodies.mass[i]
    }
  }
  return totals
}

export function starMasses(region: Region): number[] {
  const { bodies } = region
  const out: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.Star) {
      out.push(bodies.mass[i])
    }
  }
  return out
}

function holeStats(region: Region, found: Clump[]): HoleStats {
  const { bodies } = region
  let count = 0
  let mass = 0
  let largest = 0
  let largestIndex = -1
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.BlackHole) {
      continue
    }
    count++
    mass += bodies.mass[i]
    if (bodies.mass[i] > largest) {
      largest = bodies.mass[i]
      largestIndex = i
    }
  }
  const top = found[0]
  const atLargestHalo =
    largestIndex < 0 || top === undefined
      ? null
      : Math.hypot(bodies.x[largestIndex] - top.cx, bodies.y[largestIndex] - top.cy) < top.radius90
  return { count, mass, largest, atLargestHalo }
}

function fofClump(h: Halo): Clump {
  return { cx: h.cx, cy: h.cy, mass: h.mass, count: h.members.length, radius90: h.radius90, rt: null }
}

function r90Fraction(): number {
  let lo = 0
  let hi = 1
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2
    if (enclosedFraction(mid) < 0.9) {
      lo = mid
    } else {
      hi = mid
    }
  }
  return hi
}

function recordClumps(region: Region): Clump[] {
  const { bodies } = region
  const out: Clump[] = []
  for (const rec of haloRecords(region)) {
    const a = bodies.indexOf(rec.anchorId)
    if (a < 0) {
      continue
    }
    out.push({
      cx: bodies.x[a],
      cy: bodies.y[a],
      mass: rec.M,
      count: rec.grainsAbsorbed + rec.members.length,
      radius90: rec.r_t * r90Fraction(),
      rt: rec.r_t,
    })
  }
  return out
}

function leftoverClumps(region: Region, records: Clump[]): Clump[] {
  const { bodies } = region
  const bound = new Set<number>(haloRecords(region).flatMap((rec: HaloRecord) => rec.members))
  const rows: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.DarkMatter && !bound.has(bodies.id[i])) {
      rows.push(i)
    }
  }
  if (rows.length === 0) {
    return []
  }
  const xs = Float64Array.from(rows, (i) => bodies.x[i])
  const ys = Float64Array.from(rows, (i) => bodies.y[i])
  const ms = Float64Array.from(rows, (i) => bodies.mass[i])
  const ids = Float64Array.from(rows, (i) => bodies.id[i])
  const { groups } = friendsOfFriends(xs, ys, ids, HALO_LINKING * spacingOf(bodies, Kind.DarkMatter))
  const out: Clump[] = []
  for (const group of groups) {
    if (group.length < HALO_MIN_MEMBERS) {
      continue
    }
    let mass = 0
    let sx = 0
    let sy = 0
    for (const k of group) {
      mass += ms[k]
      sx += ms[k] * xs[k]
      sy += ms[k] * ys[k]
    }
    const cx = mass > 0 ? sx / mass : 0
    const cy = mass > 0 ? sy / mass : 0
    if (records.some((r) => r.rt !== null && Math.hypot(cx - r.cx, cy - r.cy) < r.rt)) {
      continue
    }
    out.push({
      cx,
      cy,
      mass,
      count: group.length,
      radius90: quantile(group.map((k) => Math.hypot(xs[k] - cx, ys[k] - cy)), 0.9),
      rt: null,
    })
  }
  return out
}

export function haloCatalog(region: Region): Clump[] {
  if (!Object.hasOwn(region.featureState, HALOS_FEATURE_ID)) {
    return halos(region.bodies, Kind.DarkMatter, HALO_LINKING, HALO_MIN_MEMBERS).map(fofClump)
  }
  const records = recordClumps(region)
  return [...records, ...leftoverClumps(region, records)]
}

function absorbedGrains(region: Region): number {
  return haloRecords(region).reduce((sum, rec) => sum + rec.grainsAbsorbed, 0)
}

export function boundMassOf(region: Region): number {
  return haloRecords(region).reduce((sum, rec) => sum + rec.M, 0)
}

export function ventedOf(region: Region): number {
  return capActive(region) ? capState(region).ventedToVoid : 0
}

export function snapshotOf(region: Region): Snapshot {
  const found = haloCatalog(region)
  const galaxy = galaxyStats(region, found, [Kind.Star])
  const stellarGalaxy = galaxyStats(region, found, STELLAR_KINDS)
  const inflow = region.featureState.inflow as { inflowMass: number } | undefined
  const dmTotal = countKind(region, Kind.DarkMatter) + absorbedGrains(region)
  const dmMembers = found.reduce((sum, h) => sum + h.count, 0)
  return {
    halos: found,
    bound: boundMassOf(region),
    vented: ventedOf(region),
    stars: countKind(region, Kind.Star),
    whiteDwarfs: countKind(region, Kind.WhiteDwarf),
    neutronStars: countKind(region, Kind.NeutronStar),
    stellar: STELLAR_KINDS.reduce((sum, kind) => sum + countKind(region, kind), 0),
    dust: dustCount(region),
    cap: dustCap(region),
    inflowMass: inflow?.inflowMass ?? 0,
    bodies: region.bodies.count,
    largestGalaxy: galaxy.largest,
    starsInHalos: galaxy.inHalos,
    largestStellar: stellarGalaxy.largest,
    stellarInHalos: stellarGalaxy.inHalos,
    dmTotal,
    gasInHalos: gasInHalos(region, found),
    dmInHalos: dmTotal === 0 ? 0 : dmMembers / dmTotal,
    masses: massByKind(region),
    holes: holeStats(region, found),
  }
}

export function deathCount(l: StarLedger): number {
  return l.deathWhiteDwarf + l.deathNeutronStar + l.deathBlackHole
}

export function expectedStars(r: SeedResult): number {
  const l = r.ledger
  return (
    (r.snapshots.get(0)?.stars ?? 0) +
    r.births +
    l.remnantStars -
    l.starStarRemovals -
    l.blackHoleAbsorbed -
    l.otherRemovals -
    deathCount(l)
  )
}

export function initialMass(): number {
  const cosmic = scaledCosmic()
  return cosmic.dmCount * cosmic.dmMass + cosmic.gasCount * cosmic.gasMass
}

export function massResidual(s: Snapshot): number {
  const total = s.masses.dust + s.masses.star + s.masses.bh + s.masses.compact + s.masses.dm + s.bound + s.vented
  return total - (initialMass() + s.inflowMass)
}

function nearestSnapshot(snapshots: Map<number, Snapshot>, t: number): Clump[] {
  const last = Math.max(...snapshots.keys())
  const key = Math.min(last, Math.round(t / SNAP_SECONDS) * SNAP_SECONDS)
  return snapshots.get(key)?.halos ?? []
}

interface Point {
  t: number
  x: number
  y: number
}

export function countInHalos(snapshots: Map<number, Snapshot>, events: Point[]): number {
  return events.filter((e) => inAnyHalo(nearestSnapshot(snapshots, e.t), e.x, e.y)).length
}

export function kindLabel(kind: number): string {
  if (kind < 0) {
    return 'none'
  }
  return Object.entries(Kind).find(([, v]) => v === kind)?.[0] ?? String(kind)
}
