import { PRESSURE } from '../config'
import { defineFeature, type Feature } from '../engine/feature'
import type { Region } from '../engine/region'
import type { ForceField } from '../engine/systems'
import { Kind } from '../sim/bodies'
import { depositGas, nodeIndices, nodeKey, type GasGrid } from './gasGrid'

export interface GasNodes {
  grid: GasGrid
  coords: [number, number][]
  hot: Uint8Array
  sound: Float64Array
}

function markHii(region: Region, grid: GasGrid, hot: Uint8Array): void {
  const { bodies } = region
  const { cell, hiiRadius, hiiMaxAge } = PRESSURE
  for (let i = 0; i < bodies.count; i++) {
    if (bodies.kind[i] !== Kind.Star || !(bodies.age[i] < hiiMaxAge)) {
      continue
    }
    const x = bodies.x[i]
    const y = bodies.y[i]
    const r = hiiRadius * Math.cbrt(bodies.mass[i])
    for (let ix = Math.ceil((x - r) / cell); ix <= Math.floor((x + r) / cell); ix++) {
      for (let iy = Math.ceil((y - r) / cell); iy <= Math.floor((y + r) / cell); iy++) {
        if (Math.hypot(ix * cell - x, iy * cell - y) >= r) {
          continue
        }
        const slot = grid.slots.get(nodeKey(ix, iy))
        if (slot !== undefined) {
          hot[slot] = 1
        }
      }
    }
  }
}

export function gasNodes(region: Region, cell: number = PRESSURE.cell): GasNodes {
  const { bodies } = region
  const grid = depositGas(bodies, (i) => bodies.kind[i] === Kind.Dust, cell)
  const n = grid.mass.length
  const coords: [number, number][] = new Array(n)
  for (const [key, slot] of grid.slots) {
    coords[slot] = nodeIndices(key)
  }
  const hot = new Uint8Array(n)
  if (PRESSURE.hiiSoundSpeed > 0) {
    markHii(region, grid, hot)
  }
  const sound = new Float64Array(n)
  for (let s = 0; s < n; s++) {
    sound[s] = hot[s] === 1 ? PRESSURE.hiiSoundSpeed : PRESSURE.soundSpeed
  }
  return { grid, coords, hot, sound }
}

const gasPressure: ForceField = {
  id: 'pressure.gas',
  apply(region: Region): void {
    if (!(PRESSURE.soundSpeed > 0)) {
      return
    }
    const { bodies } = region
    const cell = PRESSURE.cell
    const { grid, coords, sound } = gasNodes(region, cell)
    const n = grid.mass.length
    const pressure = new Float64Array(n)
    for (let s = 0; s < n; s++) {
      pressure[s] = (sound[s] * sound[s] * grid.mass[s]) / (cell * cell)
    }
    const fx = new Float64Array(n)
    const fy = new Float64Array(n)
    const half = cell / 2
    for (let s = 0; s < n; s++) {
      const [ix, iy] = coords[s]
      const right = grid.slots.get(nodeKey(ix + 1, iy))
      if (right !== undefined) {
        const f = half * (pressure[s] + pressure[right])
        fx[s] -= f
        fx[right] += f
      }
      const up = grid.slots.get(nodeKey(ix, iy + 1))
      if (up !== undefined) {
        const f = half * (pressure[s] + pressure[up])
        fy[s] -= f
        fy[up] += f
      }
    }
    for (let i = 0; i < bodies.count; i++) {
      if (bodies.kind[i] !== Kind.Dust) {
        continue
      }
      const fxp = bodies.x[i] / cell
      const fyp = bodies.y[i] / cell
      const ix = Math.floor(fxp)
      const iy = Math.floor(fyp)
      const tx = fxp - ix
      const ty = fyp - iy
      let ax = 0
      let ay = 0
      for (let dx = 0; dx <= 1; dx++) {
        for (let dy = 0; dy <= 1; dy++) {
          const w = (dx === 1 ? tx : 1 - tx) * (dy === 1 ? ty : 1 - ty)
          if (w === 0) {
            continue
          }
          const s = grid.slots.get(nodeKey(ix + dx, iy + dy))
          if (s === undefined) {
            continue
          }
          ax += (w * fx[s]) / grid.mass[s]
          ay += (w * fy[s]) / grid.mass[s]
        }
      }
      bodies.ax[i] += ax
      bodies.ay[i] += ay
    }
  },
}

export const pressureFeature: Feature = defineFeature({
  id: 'pressure',
  forces: [gasPressure],
})
