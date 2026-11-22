import { nearImage } from '../render/period'
import { Kind } from '../sim/bodies'
import { AU_PER_X } from '../systems/constants'
import { ROCKY_FEH_1AU, ROCKY_FULL_Z } from '../systems/formation'

/* Bin edges in units of the member stars' half-count radius r50. */
export const BAND_EDGES: readonly number[] = [0, 0.5, 1, 2, 3]
export const MIN_BIN_STARS = 6
const MIN_STARS = 4 * MIN_BIN_STARS
const BIN_CENTRES = BAND_EDGES.slice(1).map((edge, k) => (edge + BAND_EDGES[k]) / 2)
const GRID_STEP = 0.05
const ROCKY_LOG = Math.log10(ROCKY_FULL_Z)
const INNERMOST_ROCKY_AU = 0.03 * AU_PER_X
const ROCKY_FIRST_Z = Math.pow(10, ROCKY_FEH_1AU) * INNERMOST_ROCKY_AU

export interface MetalSource {
  count: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  z: ArrayLike<number>
}

export interface Band {
  inner: number
  outer: number
}

/* The median birth Z/Z☉ of the member stars in each radial bin (null with too few stars), r50 in world units, and the band of radii (in r50) where rocky worlds are likely: median Z at or above the full rocky threshold of formsWith (the outermost slot). poor means no bin reaches even the innermost rocky slot's threshold, which is where formsWith first lets a rocky world form. */
export interface MetalBands {
  r50: number
  medians: (number | null)[]
  counts: number[]
  band: Band | null
  poor: boolean
}

function median(values: number[]): number {
  values.sort((a, b) => a - b)
  const mid = values.length >> 1
  return values.length % 2 === 1 ? values[mid] : (values[mid - 1] + values[mid]) / 2
}

function logZAt(r: number, points: readonly [number, number][]): number {
  if (r <= points[0][0]) {
    return points[0][1]
  }
  for (let k = 1; k < points.length; k++) {
    if (r <= points[k][0]) {
      const [r0, z0] = points[k - 1]
      const [r1, z1] = points[k]
      return z0 + ((z1 - z0) * (r - r0)) / (r1 - r0)
    }
  }
  return points[points.length - 1][1]
}

/* The widest run of radii, on a 0.05 r50 grid out to 3 r50, whose interpolated log Z sits at or above the full rocky threshold. */
export function bandOf(medians: readonly (number | null)[]): Band | null {
  const points: [number, number][] = []
  medians.forEach((z, k) => {
    if (z !== null) {
      points.push([BIN_CENTRES[k], Math.log10(Math.max(z, 1e-6))])
    }
  })
  if (points.length === 0) {
    return null
  }
  const last = BAND_EDGES[BAND_EDGES.length - 1]
  let best: Band | null = null
  let start: number | null = null
  for (let step = 0; step * GRID_STEP <= last + 1e-9; step++) {
    const r = Math.round(step * GRID_STEP * 100) / 100
    const logZ = logZAt(r, points)
    const inside = logZ >= ROCKY_LOG
    if (inside && start === null) {
      start = r
    }
    const closes = start !== null && (!inside || step * GRID_STEP + GRID_STEP > last + 1e-9)
    if (closes && start !== null) {
      const end = inside ? r : Math.round((r - GRID_STEP) * 100) / 100
      if (end > start && (best === null || end - start > best.outer - best.inner)) {
        best = { inner: start, outer: end }
      }
      start = null
    }
  }
  return best
}

function poorOf(medians: readonly (number | null)[]): boolean {
  const known = medians.filter((z): z is number => z !== null)
  return known.length > 0 && known.every((z) => z < ROCKY_FIRST_Z)
}

export function metalBands(source: MetalSource, members: ReadonlySet<number>, cx: number, cy: number, period: number): MetalBands | null {
  const dist: number[] = []
  const zs: number[] = []
  for (let i = 0; i < source.count; i++) {
    if (source.kind[i] !== Kind.Star || source.z[i] < 0 || !members.has(source.id[i])) {
      continue
    }
    dist.push(Math.hypot(nearImage(source.x[i], cx, period) - cx, nearImage(source.y[i], cy, period) - cy))
    zs.push(source.z[i])
  }
  if (dist.length < MIN_STARS) {
    return null
  }
  const r50 = Math.max(1e-6, median(dist.slice()))
  const bins: number[][] = BIN_CENTRES.map(() => [])
  for (let k = 0; k < dist.length; k++) {
    const r = dist[k] / r50
    for (let b = 0; b < bins.length; b++) {
      if (r >= BAND_EDGES[b] && r < BAND_EDGES[b + 1]) {
        bins[b].push(zs[k])
        break
      }
    }
  }
  const medians = bins.map((values) => (values.length >= MIN_BIN_STARS ? median(values) : null))
  return { r50, medians, counts: bins.map((values) => values.length), band: bandOf(medians), poor: poorOf(medians) }
}

export const BAND_BLEND = 0.25
const LOG_FLOOR = 1e-6

function blendLog(old: number, fresh: number, weight: number): number {
  const from = Math.log10(Math.max(old, LOG_FLOOR))
  return Math.pow(10, from + weight * (Math.log10(Math.max(fresh, LOG_FLOOR)) - from))
}

/* One pass's medians jump as a few stars cross bin edges, so the card and the ring follow a running blend over the passes of one galaxy: log Z per bin and r50 move a quarter of the way each pass, a bin that runs short keeps its last value, and a pass with too few stars keeps the last bands. */
export function blendBands(prev: MetalBands | null, fresh: MetalBands | null, weight = BAND_BLEND): MetalBands | null {
  if (prev === null || fresh === null) {
    return fresh ?? prev
  }
  const medians = fresh.medians.map((z, k) => {
    const old = prev.medians[k]
    return z === null ? old : old === null ? z : blendLog(old, z, weight)
  })
  return { r50: prev.r50 + weight * (fresh.r50 - prev.r50), medians, counts: fresh.counts, band: bandOf(medians), poor: poorOf(medians) }
}

/* The selected galaxy's metal bands, refreshed at each tracker pass and when the selection changes. */
export class GalaxyMetals {
  private uid: number | null = null
  private bands: MetalBands | null = null
  private due = true

  notePass(): void {
    this.due = true
  }

  update(source: MetalSource & { period: number }, uid: number | undefined, members: ReadonlySet<number>, cx: number, cy: number): void {
    if (uid === undefined) {
      this.uid = null
      this.bands = null
      return
    }
    if (!this.due && uid === this.uid) {
      return
    }
    this.due = false
    const fresh = metalBands(source, members, cx, cy, source.period)
    this.bands = uid === this.uid ? blendBands(this.bands, fresh) : fresh
    this.uid = uid
  }

  of(uid: number): MetalBands | null {
    return uid === this.uid ? this.bands : null
  }
}
