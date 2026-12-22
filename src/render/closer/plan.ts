import { hash32 } from '../../sim/rng'
import type { CloserFrame } from './frame'
import { GROUND, type Ground } from './ground'
import { PURPOSE } from '../../systems/world/config'
import { FAMILY, VIEW_H, VIEW_W } from './types'

/* The lot plan of a city (design 5.5): a fixed grid of lots keyed by the city's seed, ordered in rings from the centre, with radial spokes left open as the main roads. It never depends on the era or the size, so a growing town keeps its old core and a new era only rebuilds lots: it never moves them. Read from the core's ground alone, so it never depends on the window. Built once per city (cold). */
export const LOT_W = 7
export const LOT_H = 5
export const FOOT_W = 6
export const FOOT_D = 4

export interface Plan {
  seed: number
  cx: number
  cy: number
  /* Per lot in ring order: footprint top-left, its grid cell, distance from the centre (aspect-corrected), angle, and a keyed unit draw. */
  x: Int16Array
  y: Int16Array
  gx: Int16Array
  gy: Int16Array
  d: Float32Array
  a: Float32Array
  u: Float32Array
  count: number
  /* Lot index by grid cell (-1 for none), and the lots in back-to-front order for drawing. */
  cols: number
  rows: number
  grid: Int16Array
  order: Int16Array
  /* The spoke angles (radians) of the main roads, and the axis of the parade (the first spoke). */
  spokes: Float32Array
}

const ASPECT = 1.3

function unit(seed: number, k: number): number {
  return hash32(seed, k) / 4294967296
}

function onSpoke(spokes: Float32Array, x: number, y: number, cx: number, cy: number): boolean {
  const dx = x - cx
  const dy = (y - cy) * ASPECT
  const r = Math.hypot(dx, dy)
  if (r < 6) {
    return false
  }
  for (let k = 0; k < spokes.length; k++) {
    const sx = Math.cos(spokes[k])
    const sy = Math.sin(spokes[k])
    const along = dx * sx + dy * sy
    if (along > 0 && Math.abs(dx * sy - dy * sx) < 2.2) {
      return true
    }
  }
  return false
}

function buildable(g: Ground, x: number, y: number, shelf: boolean): boolean {
  for (let j = 0; j < FOOT_D; j++) {
    for (let i = 0; i < FOOT_W; i++) {
      const px = x + i
      const py = y + j
      if (px < 1 || py < 1 || px >= VIEW_W - 1 || py >= VIEW_H - 1) {
        return false
      }
      const k = g.kind[py * VIEW_W + px]
      if (shelf ? k === GROUND.deep : k <= GROUND.shallow || k === GROUND.river || k === GROUND.rock) {
        return false
      }
    }
  }
  return true
}

/* Where a town is first founded (design 5.4): a port at its shore, a mine at the foot of its hills, the rest at the centre of the site. Keyed by the origin purpose, which a town never changes, so the plan stays fixed. */
function anchorOf(g: Ground, origin: number): [number, number] {
  const mid: [number, number] = [Math.floor(VIEW_W / 2), Math.floor(VIEW_H / 2)]
  const [dx, dy] = origin === PURPOSE.port ? g.toWater : origin === PURPOSE.mining ? g.toHill : [0, 0]
  if ((dx === 0 && dy === 0) || g.family === FAMILY.tidewright || g.family === FAMILY.deepglow) {
    return mid
  }
  const stop = (k: number): boolean => (origin === PURPOSE.port ? k <= GROUND.shallow : k === GROUND.hill || k === GROUND.rock)
  for (let t = 0; t < 90; t++) {
    const x = Math.round(mid[0] + dx * t)
    const y = Math.round(mid[1] + (dy * t) / ASPECT)
    if (x < 0 || y < 0 || x >= VIEW_W || y >= VIEW_H) {
      break
    }
    if (stop(g.kind[y * VIEW_W + x])) {
      const port = origin === PURPOSE.port
      const back = Math.max(0, t - (port ? 14 : 24))
      const [mx, my] = port ? [60, 30] : [36, 14]
      return [Math.round(mid[0] + Math.max(-mx, Math.min(mx, dx * back))), Math.round(mid[1] + Math.max(-my, Math.min(my, (dy * back) / ASPECT)))]
    }
  }
  return mid
}

export function buildPlan(g: Ground, seed: number, origin: number): Plan {
  const shelf = g.family === FAMILY.tidewright
  const [cx, cy] = anchorOf(g, origin)
  const ox = Math.floor(unit(seed, 1) * LOT_W)
  const oy = Math.floor(unit(seed, 2) * LOT_H)
  const nSpokes = 3 + Math.floor(unit(seed, 3) * 3)
  const spokes = new Float32Array(nSpokes)
  const turn = unit(seed, 4) * Math.PI * 2
  for (let k = 0; k < nSpokes; k++) {
    spokes[k] = turn + (k * Math.PI * 2) / nSpokes + (unit(seed, 10 + k) - 0.5) * 0.5
  }
  const cols = Math.ceil(VIEW_W / LOT_W) + 1
  const rows = Math.ceil(VIEW_H / LOT_H) + 1
  const cand: { x: number; y: number; gx: number; gy: number; d: number; a: number; u: number }[] = []
  for (let gy = 0; gy < rows; gy++) {
    for (let gx = 0; gx < cols; gx++) {
      const x = gx * LOT_W + ox - LOT_W
      const y = gy * LOT_H + oy - LOT_H
      const mx = x + FOOT_W / 2
      const my = y + FOOT_D / 2
      if (!buildable(g, x, y, shelf) || onSpoke(spokes, mx, my, cx, cy)) {
        continue
      }
      const u = unit(seed, 100 + gy * cols + gx)
      const d = Math.hypot(mx - cx, (my - cy) * ASPECT)
      cand.push({ x, y, gx, gy, d: d + (u - 0.5) * 6, a: Math.atan2((my - cy) * ASPECT, mx - cx), u })
    }
  }
  cand.sort((p, q) => p.d - q.d || p.gy - q.gy || p.gx - q.gx)
  const n = cand.length
  const plan: Plan = {
    seed,
    cx,
    cy,
    x: new Int16Array(n),
    y: new Int16Array(n),
    gx: new Int16Array(n),
    gy: new Int16Array(n),
    d: new Float32Array(n),
    a: new Float32Array(n),
    u: new Float32Array(n),
    count: n,
    cols,
    rows,
    grid: new Int16Array(cols * rows).fill(-1),
    order: new Int16Array(n),
    spokes,
  }
  cand.forEach((c, i) => {
    plan.x[i] = c.x
    plan.y[i] = c.y
    plan.gx[i] = c.gx
    plan.gy[i] = c.gy
    plan.d[i] = c.d
    plan.a[i] = c.a
    plan.u[i] = c.u
    plan.grid[c.gy * cols + c.gx] = i
  })
  const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => plan.y[p] - plan.y[q] || plan.x[p] - plan.x[q])
  plan.order.set(order)
  return plan
}

/* Per pixel of a picture: its distance from the centre in the same metric, for fields and growth at the edge. */
export function distances(plan: Plan, f: CloserFrame): Float32Array {
  const out = new Float32Array(f.w * f.h)
  for (let y = 0 - f.oy, i = 0; y < f.h - f.oy; y++) {
    for (let x = 0 - f.ox; x < f.w - f.ox; x++, i++) {
      out[i] = Math.hypot(x - plan.cx, (y - plan.cy) * ASPECT)
    }
  }
  return out
}

/* The angle from the centre to a pixel offset, in the plan's metric. */
export function angleOf(dx: number, dy: number): number {
  return Math.atan2(dy * ASPECT, dx)
}

export function angleGap(a: number, b: number): number {
  const d = Math.abs(a - b) % (Math.PI * 2)
  return d > Math.PI ? Math.PI * 2 - d : d
}

export { ASPECT, onSpoke }
