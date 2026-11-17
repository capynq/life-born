import type { Bodies } from '../src/sim/bodies'

export function centreOf(bodies: Bodies, indices: number[]): { total: number; cx: number; cy: number; mvx: number; mvy: number } {
  let total = 0
  let cx = 0
  let cy = 0
  let mvx = 0
  let mvy = 0
  for (const i of indices) {
    const m = bodies.mass[i]
    total += m
    cx += m * bodies.x[i]
    cy += m * bodies.y[i]
    mvx += m * bodies.vx[i]
    mvy += m * bodies.vy[i]
  }
  return total > 0 ? { total, cx: cx / total, cy: cy / total, mvx: mvx / total, mvy: mvy / total } : { total, cx: 0, cy: 0, mvx: 0, mvy: 0 }
}

export function halfMassRadius(bodies: Bodies, indices: number[]): number {
  const { total, cx, cy } = centreOf(bodies, indices)
  if (indices.length === 0 || total <= 0) {
    return NaN
  }
  const radii = indices
    .map((i) => ({ r: Math.hypot(bodies.x[i] - cx, bodies.y[i] - cy), m: bodies.mass[i] }))
    .sort((p, q) => p.r - q.r)
  let acc = 0
  for (const e of radii) {
    acc += e.m
    if (acc >= total / 2) {
      return e.r
    }
  }
  return radii[radii.length - 1].r
}

export function spinOf(bodies: Bodies, indices: number[]): number {
  const { total, cx, cy, mvx, mvy } = centreOf(bodies, indices)
  if (indices.length < 3 || total <= 0) {
    return NaN
  }
  const parts: { m: number; ux: number; uy: number; dvx: number; dvy: number; vt: number }[] = []
  let weight = 0
  let tangential = 0
  for (const i of indices) {
    const rx = bodies.x[i] - cx
    const ry = bodies.y[i] - cy
    const r = Math.hypot(rx, ry)
    if (r === 0) {
      continue
    }
    const ux = -ry / r
    const uy = rx / r
    const dvx = bodies.vx[i] - mvx
    const dvy = bodies.vy[i] - mvy
    const m = bodies.mass[i]
    const vt = dvx * ux + dvy * uy
    parts.push({ m, ux, uy, dvx, dvy, vt })
    weight += m
    tangential += m * vt
  }
  if (weight <= 0) {
    return NaN
  }
  const meanT = tangential / weight
  let resSq = 0
  for (const p of parts) {
    const ex = p.dvx - meanT * p.ux
    const ey = p.dvy - meanT * p.uy
    resSq += p.m * (ex * ex + ey * ey)
  }
  const sigma = Math.sqrt(resSq / weight)
  return sigma > 0 ? Math.abs(meanT) / sigma : NaN
}
