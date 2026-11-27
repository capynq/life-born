import { Kind } from '../sim/bodies'
import { friendsOfFriends } from '../sim/fof'
import { nearImage } from '../render/period'
import { BIND, Binder, type BindContext } from './binding'

export const LINKING_FACTOR = 0.2
export const MIN_MEMBERS = 8
const BOX_EPSILON = 1e-9
const RADIUS_PERCENTILE = 0.9
/* Bound members reach far past the visible body, so in the expanding box a galaxy's radius is its half-member radius, which matches the old link-based r90. */
const BOUND_RADIUS_PERCENTILE = 0.5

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
  sysId?: ArrayLike<number>
  sysMask?: ArrayLike<number>
  sysCut?: ArrayLike<number>
  sysForming?: ArrayLike<number>
  sysTraits?: ArrayLike<number>
  hand?: Float64Array
  pairStage?: ArrayLike<number> | undefined
  pairMassA?: ArrayLike<number> | undefined
  pairMassB?: ArrayLike<number> | undefined
  pairSep?: ArrayLike<number> | undefined
  holeState?: ArrayLike<number> | undefined
  period?: number
  originX?: number
  originY?: number
  hubble?: number
}

export function isStellar(kind: number): boolean {
  return kind === Kind.Star || kind === Kind.WhiteDwarf || kind === Kind.NeutronStar || kind === Kind.BlackHole
}

export function massWeight(mass: number): number {
  return mass > 0 ? mass : 1
}

function imageShifts(offset: number, period: number, linking: number): number[] {
  const shifts = [0]
  if (offset < linking) {
    shifts.push(period)
  }
  if (offset > period - linking) {
    shifts.push(-period)
  }
  return shifts
}

export class ClusterFinder {
  private index: number[] = []
  private xs = new Float64Array(0)
  private ys = new Float64Array(0)
  private ids = new Float64Array(0)
  private linking = 0
  private readonly binder = new Binder()

  get linkLength(): number {
    return this.linking
  }

  reset(): void {
    this.binder.reset()
  }

  find(source: GalaxySource, context?: BindContext): number[][] {
    if (context === undefined || !((source.period ?? 0) > 0)) {
      return this.fofGroups(source, MIN_MEMBERS)
    }
    return this.binder.groups(source, this.fofGroups(source, BIND.minMembers), context)
  }

  private fofGroups(source: GalaxySource, minMembers: number): number[][] {
    const index = this.index
    index.length = 0
    this.linking = 0
    for (let i = 0; i < source.count; i++) {
      if (isStellar(source.kind[i])) {
        index.push(i)
      }
    }
    const n = index.length
    if (n < minMembers) {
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
    const period = source.period ?? 0
    if (period > 0) {
      return this.wrappedClusters(source, n, period, minMembers)
    }
    const { groups } = friendsOfFriends(this.xs.subarray(0, n), this.ys.subarray(0, n), this.ids.subarray(0, n), this.linking)
    const clusters: number[][] = []
    for (const group of groups) {
      if (group.length >= minMembers) {
        clusters.push(group.map((k) => index[k]))
      }
    }
    return clusters
  }

  private wrappedClusters(source: GalaxySource, n: number, period: number, minMembers: number): number[][] {
    const index = this.index
    const linking = this.linking
    const originX = source.originX ?? 0
    const originY = source.originY ?? 0
    const ax: number[] = []
    const ay: number[] = []
    const aid: number[] = []
    const home: number[] = []
    for (let k = 0; k < n; k++) {
      ax.push(this.xs[k])
      ay.push(this.ys[k])
      aid.push(this.ids[k])
      home.push(k)
    }
    for (let k = 0; k < n; k++) {
      const x = this.xs[k]
      const y = this.ys[k]
      for (const dx of imageShifts(x - originX, period, linking)) {
        for (const dy of imageShifts(y - originY, period, linking)) {
          if (dx === 0 && dy === 0) {
            continue
          }
          ax.push(x + dx)
          ay.push(y + dy)
          aid.push(this.ids[k])
          home.push(k)
        }
      }
    }
    const { groups } = friendsOfFriends(ax, ay, aid, linking)
    const parent = groups.map((_, g) => g)
    const root = (g: number): number => {
      let r = g
      while (parent[r] !== r) {
        parent[r] = parent[parent[r]]
        r = parent[r]
      }
      return r
    }
    const firstGroup = new Map<number, number>()
    groups.forEach((members, g) => {
      for (const k of members) {
        const body = index[home[k]]
        const seen = firstGroup.get(body)
        if (seen === undefined) {
          firstGroup.set(body, g)
        } else {
          parent[root(g)] = root(seen)
        }
      }
    })
    const merged = new Map<number, Set<number>>()
    groups.forEach((members, g) => {
      const r = root(g)
      const bodies = merged.get(r) ?? new Set<number>()
      for (const k of members) {
        bodies.add(index[home[k]])
      }
      merged.set(r, bodies)
    })
    const clusters: number[][] = []
    for (const bodies of merged.values()) {
      if (bodies.size >= minMembers) {
        clusters.push([...bodies].sort((a, b) => source.id[a] - source.id[b]))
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
  const period = source.period ?? 0
  const refX = source.x[members[0]]
  const refY = source.y[members[0]]
  for (const i of members) {
    const id = source.id[i]
    const mass = source.mass[i]
    const w = massWeight(mass)
    ids.push(id)
    weight += w
    sx += w * nearImage(source.x[i], refX, period)
    sy += w * nearImage(source.y[i], refY, period)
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
  const distances = members.map((i) => Math.hypot(nearImage(source.x[i], cx, period) - cx, nearImage(source.y[i], cy, period) - cy))
  distances.sort((a, b) => a - b)
  const percentile = period > 0 ? BOUND_RADIUS_PERCENTILE : RADIUS_PERCENTILE
  const index = Math.min(distances.length - 1, Math.ceil(percentile * distances.length) - 1)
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
