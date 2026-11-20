import type { Region } from '../../src/engine/region'
import { planetLedger, planetRetention, type PlanetCounts } from '../../src/features/planetSystems'
import { type StarLedger } from '../../src/features/starLedger'
import { Kind } from '../../src/sim/bodies'
import { friendsOfFriends } from '../../src/sim/fof'
import { MERGE_MIN_MEMBERS } from '../../src/galaxies/tracker'
import { type Clump, STELLAR_KINDS, type WorldMetrics } from './types'
import { countKind } from './snapshot'
import { quantile, median } from './stats'

const VOID_GRID = 24
const VOID_BORDER = 1

export function worldMetrics(region: Region, found: Clump[]): WorldMetrics {
  const { bodies } = region
  const stellar: number[] = []
  const stars: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (STELLAR_KINDS.includes(bodies.kind[i])) {
      stellar.push(i)
    }
    if (bodies.kind[i] === Kind.Star) {
      stars.push(i)
    }
  }
  const xs = stellar.map((i) => bodies.x[i])
  const ys = stellar.map((i) => bodies.y[i])
  const x0 = quantile(xs, 0.05)
  const x1 = quantile(xs, 0.95)
  const y0 = quantile(ys, 0.05)
  const y1 = quantile(ys, 0.95)
  const occupied = new Uint8Array(VOID_GRID * VOID_GRID)
  for (const i of stellar) {
    const cx = Math.min(VOID_GRID - 1, Math.max(0, Math.floor(((bodies.x[i] - x0) / (x1 - x0 || 1)) * VOID_GRID)))
    const cy = Math.min(VOID_GRID - 1, Math.max(0, Math.floor(((bodies.y[i] - y0) / (y1 - y0 || 1)) * VOID_GRID)))
    occupied[cy * VOID_GRID + cx] = 1
  }
  let interior = 0
  let empty = 0
  for (let cy = VOID_BORDER; cy < VOID_GRID - VOID_BORDER; cy++) {
    for (let cx = VOID_BORDER; cx < VOID_GRID - VOID_BORDER; cx++) {
      interior++
      if (occupied[cy * VOID_GRID + cx] === 0) {
        empty++
      }
    }
  }
  const pairs: number[] = []
  for (let a = 0; a < found.length; a++) {
    for (let b = a + 1; b < found.length; b++) {
      pairs.push(Math.hypot(found[a].cx - found[b].cx, found[a].cy - found[b].cy))
    }
  }
  const nearest = stars.map((i) => {
    let best = Infinity
    for (const h of found) {
      best = Math.min(best, Math.hypot(bodies.x[i] - h.cx, bodies.y[i] - h.cy))
    }
    return best
  })
  return {
    galaxies: found.length,
    voidFraction: interior === 0 ? NaN : empty / interior,
    galaxyPairMedian: median(pairs),
    starGalaxyMedian: median(nearest),
    starGalaxyP5: quantile(nearest, 0.05),
  }
}

export interface SystemsSample {
  retention: { stars: number; median: number }
  ledger: PlanetCounts | null
}

const RETENTION_AGE = 300

export function systemsSample(region: Region): SystemsSample {
  return { retention: planetRetention(region, RETENTION_AGE), ledger: planetLedger(region) }
}

export interface Quantiles {
  n: number
  p10: number
  p50: number
  p90: number
  max: number
}

export interface LedgerRecord {
  t: number
  starBorn: number
  living: number[]
  holeMass: number
  holes: number
  initialHoleMass: number
  vented: number
  ledger: StarLedger
}

export const GROUP_SAMPLES: readonly number[] = [300, 600, 1200, 1800, 2400]
const RETAIN_FROM = 1800
const RETAIN_TO = 2400
/* Frozen for every run and sample so on and off compare: median of the page rule (0.2 x star spacing) at 600-2400 s, seeds 1-2. */
const STAR_LINKING = 89.5

export interface GroupSample {
  groups: number[][]
  stars: Set<number>
  grains: number
  positions: Map<number, [number, number]>
}

export function starGroupSample(region: Region): GroupSample {
  const { bodies } = region
  const rows: number[] = []
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] === Kind.Star) {
      rows.push(i)
    }
  }
  const xs = Float64Array.from(rows, (i) => bodies.x[i])
  const ys = Float64Array.from(rows, (i) => bodies.y[i])
  const ids = Float64Array.from(rows, (i) => bodies.id[i])
  const { groups } = friendsOfFriends(xs, ys, ids, STAR_LINKING)
  return {
    groups: groups.filter((g) => g.length >= MERGE_MIN_MEMBERS).map((g) => g.map((k) => ids[k])),
    stars: new Set(ids),
    grains: countKind(region, Kind.DarkMatter),
    positions: new Map(rows.map((i): [number, [number, number]] => [bodies.id[i], [bodies.x[i], bodies.y[i]]])),
  }
}

export function largestGroupOf(sample: GroupSample): number[] {
  return sample.groups.reduce<number[]>((best, g) => (g.length > best.length ? g : best), [])
}

function boundRetention(samples: Map<number, GroupSample>): { share: number; gone: number } {
  const before = samples.get(RETAIN_FROM)
  const after = samples.get(RETAIN_TO)
  const members = before === undefined ? [] : largestGroupOf(before)
  if (after === undefined || members.length === 0) {
    return { share: NaN, gone: NaN }
  }
  const grouped = new Set(after.groups.flat())
  return {
    share: members.filter((id) => grouped.has(id)).length / members.length,
    gone: members.filter((id) => !after.stars.has(id)).length,
  }
}

export function cohortOf(samples: Map<number, GroupSample>): { alive: number; near: number } {
  const before = samples.get(RETAIN_FROM)
  const after = samples.get(RETAIN_TO)
  const members = before === undefined ? [] : largestGroupOf(before)
  if (after === undefined || members.length === 0) {
    return { alive: NaN, near: NaN }
  }
  const survivors = members.filter((id) => after.stars.has(id))
  const surviving = new Set(survivors)
  let home: number[] = []
  let homeCount = -1
  for (const group of after.groups) {
    const count = group.filter((id) => surviving.has(id)).length
    if (count > homeCount) {
      home = group
      homeCount = count
    }
  }
  const homePoints = home.map((id) => after.positions.get(id)).filter((p): p is [number, number] => p !== undefined)
  if (homePoints.length === 0) {
    return { alive: survivors.length / members.length, near: 0 }
  }
  const cx = homePoints.reduce((sum, p) => sum + p[0], 0) / homePoints.length
  const cy = homePoints.reduce((sum, p) => sum + p[1], 0) / homePoints.length
  const r90 = quantile(homePoints.map((p) => Math.hypot(p[0] - cx, p[1] - cy)), 0.9)
  const near = survivors.filter((id) => {
    const p = after.positions.get(id)
    return p !== undefined && Math.hypot(p[0] - cx, p[1] - cy) <= 2 * r90
  })
  return { alive: survivors.length / members.length, near: near.length / members.length }
}

export function groupMetrics(samples: Map<number, GroupSample>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [t, sample] of samples) {
    out[`star-groups@${t}`] = sample.groups.length
    out[`largest-group@${t}`] = largestGroupOf(sample).length
    out[`stars-in-groups@${t}`] = sample.groups.reduce((sum, g) => sum + g.length, 0)
    out[`grains@${t}`] = sample.grains
  }
  const retention = boundRetention(samples)
  out['bound-retention'] = retention.share
  out['bound-gone'] = retention.gone
  return out
}
