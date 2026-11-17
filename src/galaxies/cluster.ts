import { Kind } from '../sim/bodies'
import { friendsOfFriends } from '../sim/fof'

export const LINKING_FACTOR = 0.2
export const MIN_MEMBERS = 8
const BOX_EPSILON = 1e-9
const RADIUS_PERCENTILE = 0.9

export interface GalaxySource {
  count: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  vx: ArrayLike<number>
  vy: ArrayLike<number>
  mass: ArrayLike<number>
  age: ArrayLike<number>
}

export function isStellar(kind: number): boolean {
  return kind === Kind.Star || kind === Kind.WhiteDwarf || kind === Kind.NeutronStar || kind === Kind.BlackHole
}

export function massWeight(mass: number): number {
  return mass > 0 ? mass : 1
}

export class ClusterFinder {
  private index: number[] = []
  private xs = new Float64Array(0)
  private ys = new Float64Array(0)
  private ids = new Float64Array(0)
  private linking = 0

  get linkLength(): number {
    return this.linking
  }

  find(source: GalaxySource): number[][] {
    const index = this.index
    index.length = 0
    this.linking = 0
    for (let i = 0; i < source.count; i++) {
      if (isStellar(source.kind[i])) {
        index.push(i)
      }
    }
    const n = index.length
    if (n < MIN_MEMBERS) {
      return []
    }
    if (this.xs.length < n) {
      this.xs = new Float64Array(n * 2)
      this.ys = new Float64Array(n * 2)
      this.ids = new Float64Array(n * 2)
    }
    let minX = Infinity
    let maxX = -Infinity
    let minY = Infinity
    let maxY = -Infinity
    for (let k = 0; k < n; k++) {
      const i = index[k]
      this.xs[k] = source.x[i]
      this.ys[k] = source.y[i]
      this.ids[k] = source.id[i]
      minX = Math.min(minX, this.xs[k])
      maxX = Math.max(maxX, this.xs[k])
      minY = Math.min(minY, this.ys[k])
      maxY = Math.max(maxY, this.ys[k])
    }
    const width = Math.max(maxX - minX, BOX_EPSILON)
    const height = Math.max(maxY - minY, BOX_EPSILON)
    const spacing = Math.sqrt((width * height) / n)
    this.linking = LINKING_FACTOR * spacing
    const { groups } = friendsOfFriends(this.xs.subarray(0, n), this.ys.subarray(0, n), this.ids.subarray(0, n), this.linking)
    const clusters: number[][] = []
    for (const group of groups) {
      if (group.length >= MIN_MEMBERS) {
        clusters.push(group.map((k) => index[k]))
      }
    }
    return clusters
  }
}

export interface Summary {
  ids: number[]
  anchorId: number
  cx: number
  cy: number
  vx: number
  vy: number
  stellarMass: number
  stars: number
  whiteDwarfs: number
  neutronStars: number
  blackHoles: number
  radius: number
}

export function summarize(source: GalaxySource, members: readonly number[]): Summary {
  const ids: number[] = []
  let weight = 0
  let sx = 0
  let sy = 0
  let svx = 0
  let svy = 0
  let stellarMass = 0
  let stars = 0
  let whiteDwarfs = 0
  let neutronStars = 0
  let blackHoles = 0
  let anchorId = -1
  let holeId = -1
  let holeMass = -1
  for (const i of members) {
    const id = source.id[i]
    const mass = source.mass[i]
    const w = massWeight(mass)
    ids.push(id)
    weight += w
    sx += w * source.x[i]
    sy += w * source.y[i]
    svx += w * source.vx[i]
    svy += w * source.vy[i]
    stellarMass += mass
    const kind = source.kind[i]
    if (kind === Kind.Star) {
      stars++
    } else if (kind === Kind.WhiteDwarf) {
      whiteDwarfs++
    } else if (kind === Kind.NeutronStar) {
      neutronStars++
    } else if (kind === Kind.BlackHole) {
      blackHoles++
      if (holeId < 0 || mass > holeMass || (mass === holeMass && id < holeId)) {
        holeId = id
        holeMass = mass
      }
    }
    if (anchorId < 0 || id < anchorId) {
      anchorId = id
    }
  }
  const cx = sx / weight
  const cy = sy / weight
  const distances = members.map((i) => Math.hypot(source.x[i] - cx, source.y[i] - cy))
  distances.sort((a, b) => a - b)
  const index = Math.min(distances.length - 1, Math.ceil(RADIUS_PERCENTILE * distances.length) - 1)
  return {
    ids,
    anchorId: holeId >= 0 ? holeId : anchorId,
    cx,
    cy,
    vx: svx / weight,
    vy: svy / weight,
    stellarMass,
    stars,
    whiteDwarfs,
    neutronStars,
    blackHoles,
    radius: distances[Math.max(0, index)],
  }
}
