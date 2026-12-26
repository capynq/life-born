import { clamp, type RGB } from '../../../base/math'
import type { Plate } from '../../look/plate'
import { angleOf, newCell, type Body, type Cell } from './body'

type Edge = 'in' | 'seam' | 'lip'
const HALF = Math.PI / 2
const FLAT: readonly [number, number, number?] = [0, 0]

/* Whether a cell lies in the gap between two plates, or on the lip beside it. */
function edgeOf(body: Body, { bay, row, along, down, y }: Cell, r: number, v: number): Edge {
  const { tiling } = body.plan
  const deep = tiling === 'slab' ? 2.4 : 1.1
  const high = Math.max(8, body.plan.plate * Math.max(0.25, Math.sqrt(1 - v * v)))
  const under = row === 0 && body.plan.back === true ? 99 : down * high
  if (tiling === 'plank') {
    if (under < 1.1 || (along < 1 && (bay + row * 2) % 3 === 0)) {
      return 'seam'
    }
    return under < 2.2 ? 'lip' : 'in'
  }
  if (tiling === 'shell') {
    return along < 1 || under < 1 ? 'seam' : 'in'
  }
  if (tiling === 'scale' || tiling === 'hex') {
    return behind(body, row, along, down) || under < 1.1 ? 'seam' : 'in'
  }
  if (along < deep || under < deep) {
    return 'seam'
  }
  if (tiling === 'slab') {
    return along < deep + 2 || under < deep + 2 ? 'lip' : 'in'
  }
  return tiling === 'hoop' && along === 4 && y % 9 === 0 && r > 40 ? 'seam' : 'in'
}

/* The bent rear edge of a scale or a six-sided plate. */
function behind(body: Body, row: number, along: number, down: number): boolean {
  if (row === 0 && body.plan.back === true) {
    return along < 1
  }
  const bend = body.plan.tiling === 'scale' ? 13 * (1 - (2 * down - 1) ** 2) : 12 * (1 - Math.abs(2 * down - 1))
  return along >= bend && along < bend + 1.4
}

/* The plates of a body that are on; or, with `lone`, one of them alone. All of it, or a strip. */
export function skin(p: Plate, body: Body, on: ReadonlySet<number>, lone: number | null, from: number = body.x0, to: number = body.x1): void {
  const { left, top, w, h } = p.box
  const { facets, ink, tiling, relief } = body.plan
  const cell = newCell()
  for (let x = Math.max(from, left); x < Math.min(to, left + w); x++) {
    const [t, f] = [body.topAt(x), body.footAt(x)]
    const r = (f - t) / 2
    const [dt, df] = [(body.topAt(x + 2) - body.topAt(x - 2)) / 4, (body.footAt(x + 2) - body.footAt(x - 2)) / 4]
    for (let y = Math.max(Math.ceil(t), top); y < Math.min(f, top + h); y++) {
      body.find(x, y, cell)
      if (lone === null ? !on.has(cell.seat) : cell.seat !== lone) {
        continue
      }
      const c = ink(cell)
      const edge = edgeOf(body, cell, r, cell.v)
      const by = edge === 'seam' ? (tiling === 'shell' ? 0.8 : 0.5) : edge === 'lip' ? 1.12 : 1
      let v = cell.v
      if (facets !== undefined) {
        v = Math.sin(((Math.floor((angleOf(v) / Math.PI + 0.5) * facets * 0.9999) + 0.5) / facets) * Math.PI - HALF)
      }
      const tilt = ((1 - v) / 2) * dt - ((1 + v) / 2) * df
      const [rx, ry, rz] = relief?.(cell) ?? FLAT
      if (rz !== undefined) {
        p.put(x, y, lit(c, by), rx, ry, rz)
        continue
      }
      p.put(x, y, lit(c, by), rx + tilt + (tiling === 'scale' ? 0.28 - cell.along * 0.011 : 0) + (edge === 'lip' ? -0.3 : 0), v + ry, Math.sqrt(1 - v * v))
    }
  }
}

const lit = (c: RGB, by: number): RGB => (by === 1 ? c : [clamp(c[0] * by, 0, 255), clamp(c[1] * by, 0, 255), clamp(c[2] * by, 0, 255)])
