import type { RGB } from '../../../base/math'
import { hash } from '../../../base/math'
import type { Plate } from '../../look/plate'
import { barIn, touches } from '../../look/yard/clip'
import { DEPTH, type Draft } from '../kit/draft'
import { dim } from './vessels'

type Ramp = readonly RGB[]
/* A wheel is made arc by arc. */
const ARCS = 6
const HALF = Math.PI / 2

/* A wheel about her: its middle, how wide its rim is, how far it reaches, how much it is turned to us, and how thick its rim is. */
export interface Wheel { x: number; y: number; r: number; wide: number; turn: number; thick: number; ink: Ramp; belt: RGB | null; spokes: number }

/* The colour of its rim `e` cells across it, on the plate `at` round it: a frame at both edges, a belt in the middle. */
function tread({ x, wide, ink, belt }: Wheel, e: number, at: number): RGB {
  if (e < 5 || e > wide - 6) {
    return ink[e === 4 || e === wide - 5 ? 0 : 3]
  }
  return belt !== null && Math.abs(e - wide / 2) < 4 ? belt : ink[1 + Math.floor(hash(at + (e > wide / 2 ? 90 : 0), Math.floor(x)) * 1.99)]
}

/* The outer side of its rim, near us, or the inner one behind; `turned` tells where a place is on it. */
function rim(p: Plate, it: Wheel, [from, to]: readonly [number, number], far: boolean): void {
  const { x, y, r, wide, turn, thick, ink, belt } = it
  const R = far ? r - thick : r
  const side = far ? -1 : 1
  for (let a = from; a < to; a += 0.55 / r) {
    const [q, c] = [Math.sin(a), Math.cos(a)]
    const j = y + q * R
    if (j < p.box.top - 1 - thick || j > p.box.top + p.box.h + thick) {
      continue
    }
    const at = Math.floor((a + HALF) * (r / 26))
    const line = ((a + HALF) * (r / 26)) % 1 < 26 / r / 9
    const x0 = x - wide / 2 + side * c * turn
    const [e0, e1] = [Math.max(0, Math.floor(p.box.left - x0)), Math.min(wide, Math.ceil(p.box.left + p.box.w - x0))]
    for (let e = e0; e < e1; e++) {
      const edge = e < 5 || e > wide - 6
      const c0 = tread(it, e, at)
      const dark = line || (belt === null && Math.floor(e - wide / 2) === 0)
      p.put(x0 + e, j, far ? dim(c0, line ? 0.4 : 0.72) : dark ? dim(c0, 0.55) : c0, edge ? (e < 5 ? -0.35 : 0.35) : 0, q * side, c * 0.9 + 0.1)
    }
    /* The mouth of the rim that is turned to us shows how thick it is. */
    const last = x0 > p.box.left + p.box.w + turn || x0 + turn < p.box.left ? 0 : thick
    for (let t = 0; t < last; t++) {
      const k = 1 - t / r
      const c1 = ink[t < 2 || t > thick - 3 ? 3 : line ? 0 : at % 3 === 0 ? 2 : 1]
      p.put(x - wide / 2 + side * c * turn * k, y + q * (r - t), far ? dim(c1, 0.8) : c1, -0.75, q * 0.3, 0.6)
    }
  }
}

function spokes(p: Plate, { x, y, r, turn, spokes: n, thick }: Wheel, far: boolean, bone: Ramp): void {
  for (let k = 0; k < n; k++) {
    const a = -HALF + ((k + 0.5) / n) * Math.PI
    const [q, c] = [Math.sin(a), Math.cos(a) * (far ? -1 : 1)]
    const [to, on] = [[x + c * turn, y + q * (r - thick)], [-q * 5, 5]] as const
    for (const s of [-1, 1]) {
      barIn(p, x + s * on[1], y, to[0] + s * on[1], to[1], 4, bone[far ? 1 : 3])
    }
    for (let f = 0.18; f < 0.95; f += 0.1) {
      const [mx, my] = [x + c * turn * f, y + q * (r - thick) * f]
      barIn(p, mx - 5, my, mx + 5, my + 4, 2, bone[far ? 0 : 2])
    }
  }
}

/* It is set in a ship: its far half behind her, its near half before her, from `at` to `done`; its windows look outward. */
export function wheel(d: Draft, it: Wheel, [at, done]: readonly [number, number], lit: 'round' | 'garden' | null): void {
  const { x, y, r, wide, turn, thick } = it
  const { bone } = d.dress
  const box = { x0: x - wide / 2 - turn - 8, x1: x + wide / 2 + turn + 8, y0: y - r - 1, y1: y + r + 1 }
  const step = (done - at) / (ARCS + 1)
  d.put(DEPTH.behind + 1, at, box, (p) => spokes(p, it, true, bone))
  d.put(DEPTH.front, at, box, (p) => spokes(p, it, false, bone))
  for (let k = 0; k < ARCS; k++) {
    const arc = [-HALF + (k / ARCS) * Math.PI, -HALF + ((k + 1) / ARCS) * Math.PI] as const
    const [lo, hi] = [y + Math.sin(arc[0]) * r, y + Math.sin(arc[1]) * r]
    const part = { ...box, y0: lo - thick, y1: hi + thick }
    d.put(DEPTH.behind, at + step * (k + 1), part, (p) => rim(p, it, arc, true))
    d.put(DEPTH.front + 1, at + step * (k + 1), part, (p) => { if (touches(p, part.x0, part.y0, part.x1, part.y1)) { rim(p, it, arc, false) } })
  }
  if (lit === null) {
    return
  }
  const n = lit === 'garden' ? 5 : 11
  for (let k = 0; k < n; k++) {
    const a = -1.2 + (k / (n - 1)) * 2.4
    const [q, c] = [Math.sin(a), Math.cos(a)]
    const when = at + step * (Math.floor(((a + HALF) / Math.PI) * ARCS) + 1.2)
    if (lit === 'garden') {
      d.light(when, 'garden', Math.round(x + c * turn), Math.round(y + q * r), Math.round(wide / 2 - 9), Math.max(5, Math.round(Math.min(17, wide * 0.2) * c)))
    } else if (d.dice.at(700 + k + x) > 0.15) {
      for (const s of [-1, 1]) {
        d.light(when, 'round', Math.round(x + c * turn + s * wide * 0.23), Math.round(y + q * r), 4, 4)
      }
    }
  }
}
