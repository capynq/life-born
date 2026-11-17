import { FEEDBACK } from '../config'
import type { Region } from '../engine/region'
import { Kind, type Bodies } from '../sim/bodies'

const KEY_OFFSET = 2 ** 20
const KEY_SPAN = 2 ** 21

export interface GasGrid {
  cell: number
  slots: Map<number, number>
  mass: number[]
  px: number[]
  py: number[]
  sq: number[]
}

export function nodeKey(ix: number, iy: number): number {
  return (ix + KEY_OFFSET) * KEY_SPAN + (iy + KEY_OFFSET)
}

export function nodeIndices(key: number): [number, number] {
  const ix = Math.floor(key / KEY_SPAN) - KEY_OFFSET
  return [ix, key - (ix + KEY_OFFSET) * KEY_SPAN - KEY_OFFSET]
}

function slotFor(grid: GasGrid, ix: number, iy: number): number {
  const key = nodeKey(ix, iy)
  const found = grid.slots.get(key)
  if (found !== undefined) {
    return found
  }
  const slot = grid.mass.length
  grid.slots.set(key, slot)
  grid.mass.push(0)
  grid.px.push(0)
  grid.py.push(0)
  grid.sq.push(0)
  return slot
}

export function depositGas(bodies: Bodies, include: (index: number) => boolean, cell: number): GasGrid {
  const grid: GasGrid = { cell, slots: new Map(), mass: [], px: [], py: [], sq: [] }
  for (let i = 0; i < bodies.count; i++) {
    if (!include(i)) {
      continue
    }
    const m = bodies.mass[i]
    const vx = bodies.vx[i]
    const vy = bodies.vy[i]
    const fx = bodies.x[i] / cell
    const fy = bodies.y[i] / cell
    const ix = Math.floor(fx)
    const iy = Math.floor(fy)
    const tx = fx - ix
    const ty = fy - iy
    for (let dx = 0; dx <= 1; dx++) {
      for (let dy = 0; dy <= 1; dy++) {
        const w = (dx === 1 ? tx : 1 - tx) * (dy === 1 ? ty : 1 - ty)
        if (w === 0) {
          continue
        }
        const s = slotFor(grid, ix + dx, iy + dy)
        grid.mass[s] += m * w
        grid.px[s] += m * w * vx
        grid.py[s] += m * w * vy
        grid.sq[s] += m * w * (vx * vx + vy * vy)
      }
    }
  }
  return grid
}

export function meanVelocityAt(grid: GasGrid, x: number, y: number): [number, number] {
  const fx = x / grid.cell
  const fy = y / grid.cell
  const ix = Math.floor(fx)
  const iy = Math.floor(fy)
  const tx = fx - ix
  const ty = fy - iy
  let ax = 0
  let ay = 0
  for (let dx = 0; dx <= 1; dx++) {
    for (let dy = 0; dy <= 1; dy++) {
      const w = (dx === 1 ? tx : 1 - tx) * (dy === 1 ? ty : 1 - ty)
      if (w === 0) {
        continue
      }
      const s = grid.slots.get(nodeKey(ix + dx, iy + dy))
      if (s === undefined || grid.mass[s] <= 0) {
        continue
      }
      ax += (w * grid.px[s]) / grid.mass[s]
      ay += (w * grid.py[s]) / grid.mass[s]
    }
  }
  return [ax, ay]
}

export function nearestNode(grid: GasGrid, x: number, y: number): number | undefined {
  return grid.slots.get(nodeKey(Math.round(x / grid.cell), Math.round(y / grid.cell)))
}

export function feedbackMask(region: Region): Uint8Array | null {
  const radius = FEEDBACK.radius
  if (!(radius > 0)) {
    return null
  }
  const { bodies } = region
  const mask = new Uint8Array(bodies.count)
  const bins = new Map<number, number[]>()
  let youngCount = 0
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star || bodies.age[i] >= FEEDBACK.age) {
      continue
    }
    youngCount++
    const key = nodeKey(Math.floor(bodies.x[i] / radius), Math.floor(bodies.y[i] / radius))
    const bin = bins.get(key)
    if (bin) {
      bin.push(i)
    } else {
      bins.set(key, [i])
    }
  }
  if (youngCount === 0) {
    return mask
  }
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Dust) {
      continue
    }
    const ix = Math.floor(bodies.x[i] / radius)
    const iy = Math.floor(bodies.y[i] / radius)
    let near = false
    for (let dx = -1; dx <= 1 && !near; dx++) {
      for (let dy = -1; dy <= 1 && !near; dy++) {
        for (const j of bins.get(nodeKey(ix + dx, iy + dy)) ?? []) {
          if (Math.hypot(bodies.x[j] - bodies.x[i], bodies.y[j] - bodies.y[i]) < radius) {
            near = true
            break
          }
        }
      }
    }
    mask[i] = near ? 1 : 0
  }
  return mask
}
