import type { Bodies } from './bodies'

export interface FofResult {
  groupOf: Int32Array
  groups: number[][]
}

export interface Halo {
  cx: number
  cy: number
  mass: number
  members: number[]
  radius90: number
}

const BOX_EPSILON = 1e-9
const PERCENTILE = 0.9

export function friendsOfFriends(
  x: ArrayLike<number>,
  y: ArrayLike<number>,
  ids: ArrayLike<number>,
  linkingLength: number,
): FofResult {
  const n = x.length
  const parent = new Int32Array(n)
  const size = new Int32Array(n).fill(1)
  for (let i = 0; i < n; i++) {
    parent[i] = i
  }

  const find = (a: number): number => {
    let root = a
    while (parent[root] !== root) {
      parent[root] = parent[parent[root]]
      root = parent[root]
    }
    return root
  }

  const union = (a: number, b: number): void => {
    let ra = find(a)
    let rb = find(b)
    if (ra === rb) {
      return
    }
    if (size[ra] < size[rb]) {
      const t = ra
      ra = rb
      rb = t
    }
    parent[rb] = ra
    size[ra] += size[rb]
  }

  if (linkingLength > 0) {
    const limit = linkingLength * linkingLength
    const cellX = new Int32Array(n)
    const cellY = new Int32Array(n)
    const grid = new Map<string, number[]>()
    for (let i = 0; i < n; i++) {
      cellX[i] = Math.floor(x[i] / linkingLength)
      cellY[i] = Math.floor(y[i] / linkingLength)
      const key = `${cellX[i]},${cellY[i]}`
      const cell = grid.get(key)
      if (cell) {
        cell.push(i)
      } else {
        grid.set(key, [i])
      }
    }
    for (let i = 0; i < n; i++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          const cell = grid.get(`${cellX[i] + dx},${cellY[i] + dy}`)
          if (!cell) {
            continue
          }
          for (const j of cell) {
            if (j <= i) {
              continue
            }
            const ddx = x[j] - x[i]
            const ddy = y[j] - y[i]
            if (ddx * ddx + ddy * ddy < limit) {
              union(i, j)
            }
          }
        }
      }
    }
  }

  const byRoot = new Map<number, number[]>()
  for (let i = 0; i < n; i++) {
    const root = find(i)
    const members = byRoot.get(root)
    if (members) {
      members.push(i)
    } else {
      byRoot.set(root, [i])
    }
  }

  const groups = [...byRoot.values()]
  for (const members of groups) {
    members.sort((a, b) => ids[a] - ids[b])
  }
  groups.sort((g, h) => h.length - g.length || ids[g[0]] - ids[h[0]])

  const groupOf = new Int32Array(n)
  groups.forEach((members, g) => {
    for (const k of members) {
      groupOf[k] = g
    }
  })
  return { groupOf, groups }
}

function percentileDistance(distances: number[], fraction: number): number {
  distances.sort((a, b) => a - b)
  const index = Math.min(distances.length - 1, Math.ceil(fraction * distances.length) - 1)
  return distances[Math.max(0, index)]
}

export function spacingOf(b: Bodies, kind: number): number {
  let n = 0
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (let i = 0; i < b.count; i++) {
    if (b.kind[i] !== kind) {
      continue
    }
    n++
    minX = Math.min(minX, b.x[i])
    maxX = Math.max(maxX, b.x[i])
    minY = Math.min(minY, b.y[i])
    maxY = Math.max(maxY, b.y[i])
  }
  if (n === 0) {
    return 0
  }
  const width = Math.max(maxX - minX, BOX_EPSILON)
  const height = Math.max(maxY - minY, BOX_EPSILON)
  return Math.sqrt((width * height) / n)
}

export function halos(b: Bodies, kind: number, linkingFactor = 0.2, minMembers = 20, fixedLength?: number): Halo[] {
  const indices: number[] = []
  for (let i = 0; i < b.count; i++) {
    if (b.kind[i] === kind) {
      indices.push(i)
    }
  }
  const n = indices.length
  if (n === 0) {
    return []
  }

  const xs = new Float64Array(n)
  const ys = new Float64Array(n)
  const ids = new Float64Array(n)
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (let k = 0; k < n; k++) {
    const i = indices[k]
    xs[k] = b.x[i]
    ys[k] = b.y[i]
    ids[k] = b.id[i]
    minX = Math.min(minX, xs[k])
    maxX = Math.max(maxX, xs[k])
    minY = Math.min(minY, ys[k])
    maxY = Math.max(maxY, ys[k])
  }
  const width = Math.max(maxX - minX, BOX_EPSILON)
  const height = Math.max(maxY - minY, BOX_EPSILON)
  const spacing = Math.sqrt((width * height) / n)

  const { groups } = friendsOfFriends(xs, ys, ids, fixedLength ?? linkingFactor * spacing)
  const result: Halo[] = []
  for (const group of groups) {
    if (group.length < minMembers) {
      continue
    }
    let mass = 0
    let sx = 0
    let sy = 0
    for (const k of group) {
      const m = b.mass[indices[k]]
      mass += m
      sx += m * xs[k]
      sy += m * ys[k]
    }
    const cx = mass > 0 ? sx / mass : 0
    const cy = mass > 0 ? sy / mass : 0
    const distances = group.map((k) => Math.hypot(xs[k] - cx, ys[k] - cy))
    result.push({
      cx,
      cy,
      mass,
      members: group.map((k) => ids[k]),
      radius90: percentileDistance(distances, PERCENTILE),
    })
  }
  return result
}
