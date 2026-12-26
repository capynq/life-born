import { bayer, mix, smooth, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import type { Need } from '../flight/needs'
import { ringOf } from '../land/near/rings'
import { paintCells } from './letters'
import type { Sight } from './pick'
import { DONE, EDGE, SIGNS } from './scan.constants'

/* A thin fan of light on the screen: from where, which way, how long and half how wide at its end. */
export interface Fan {
  x: number
  y: number
  a: number
  long: number
  half: number
  /* It lies on something, and does not fade out into nothing. */
  on: boolean
}

export interface Way {
  x0: number
  y0: number
  x1: number
  y1: number
  wide: number
}

/* One bright ray goes to and fro in it. */
export function paintFan(p: Screen, { x, y, a, long, half, on }: Fan, c: RGB, k: number, t: number): void {
  const co = Math.cos(a)
  const si = Math.sin(a)
  const ray = Math.sin(t * 5.2) * 0.86
  if (p.fine > 1) {
    fineFan(p, { x, y, a, long, half, on }, c, k, ray)
    p.glow(x, y, 7, c, 0.8 * k, 4)
    return
  }
  for (let d = 0; d <= long; d += 0.8) {
    const f = d / Math.max(1, long)
    const w = 0.6 + half * f
    const fade = (on ? 1 - 0.35 * f : 1 - f) * k
    for (let v = -w; v <= w; v += 0.8) {
      const e = v / w
      const X = Math.round(x + co * d - si * v)
      const Y = Math.round(y + si * d + co * v)
      const hot = Math.abs(e - ray) * w < 0.8
      if (hot || Math.abs(e) > 1 - 1.3 / Math.max(1.3, w)) {
        p.add(X, Y, ...c, (hot ? 0.4 : 0.26) * fade)
      } else if (bayer(X, Y) < 0.42) {
        p.add(X, Y, ...c, 0.2 * fade)
      }
    }
  }
  p.glow(x, y, 7, c, 0.8 * k, 4)
}

/* The same fan from near: its rims and its ray are fine lines. */
function fineFan(p: Screen, { x, y, a, long, half, on }: Fan, c: RGB, k: number, ray: number): void {
  const co = Math.cos(a)
  const si = Math.sin(a)
  const ends = [-1, 1].map((e) => ({ x: x + co * long - si * half * e, y: y + si * long + co * half * e }))
  p.shed(Math.min(x, ends[0].x, ends[1].x) - 1, Math.min(y, ends[0].y, ends[1].y) - 1, Math.max(x, ends[0].x, ends[1].x) + 1, Math.max(y, ends[0].y, ends[1].y) + 1, c, (X, Y, grain) => {
    const d = (X - x) * co + (Y - y) * si
    const f = d / Math.max(1, long)
    const w = 0.6 + half * f
    const e = ((Y - y) * co - (X - x) * si) / w
    if (d < 0 || f > 1 || e < -1 || e > 1) {
      return 0
    }
    const fade = (on ? 1 - 0.35 * f : 1 - f) * k
    const hot = Math.abs(e - ray) * w < 0.36
    return hot || (1 - Math.abs(e)) * w < 0.36 ? (hot ? 0.55 : 0.36) * fade : grain < 0.42 ? 0.24 * fade : 0
  })
}

/* Lines lie round the thing, and one bright one runs over it. `x`, `y`: its middle on the screen; `age`: seconds it was looked at. */
export function paintRead(p: Screen, s: Sight, x: number, y: number, age: number, k: number): void {
  const rx = s.rx + 1
  const ry = s.ry + 1
  const run = -ry * Math.cos(age * 3.4)
  const seen = smooth(0, 0.5, age) * 1.2
  if (p.fine > 1) {
    p.shed(x - rx, y - ry, x + rx, y + ry, s.c, (X, Y) => {
      const [i, j] = [X - x, Y - y]
      const side = (i / rx) ** 2
      if (side + (j / ry) ** 2 > 1 || s.cover?.(Math.round(i), Math.round(j)) === false) {
        return 0
      }
      const bow = j - (1 - side) * ry * 0.22
      const line = (((bow + 60) % 4) + 4) % 4
      return Math.abs(bow - run) < 0.4 ? 0.95 * k : (line < 0.36 || line > 3.64) && (j + ry) / (2 * ry) < seen ? 0.6 * k : 0
    })
    return
  }
  for (let j = -Math.ceil(ry); j <= ry; j++) {
    for (let i = -Math.ceil(rx); i <= rx; i++) {
      const side = (i / rx) ** 2
      if (side + (j / ry) ** 2 > 1 || s.cover?.(i, j) === false) {
        continue
      }
      const bow = j - (1 - side) * ry * 0.22
      if (Math.abs(bow - run) < 0.8) {
        p.add(Math.round(x) + i, Math.round(y) + j, 255, 255, 255, 0.85 * k)
      } else if (((Math.round(bow + 60) % 4) + 4) % 4 === 0 && (j + ry) / (2 * ry) < seen) {
        p.add(Math.round(x) + i, Math.round(y) + j, ...s.c, 0.5 * k)
      }
    }
  }
}

/* The light that carries a drawing. */
export function paintBeam(p: Screen, { x0, y0, x1, y1, wide }: Way, c: RGB, k: number): void {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)))
  for (let q = 0; q <= n; q++) {
    const f = q / n
    const h = 1 + wide * f
    const Y = Math.round(mix(y0, y1, f))
    for (let i = -h; i <= h; i++) {
      const X = Math.round(mix(x0, x1, f) + i)
      if (bayer(X, Y) < 0.5) {
        p.add(X, Y, ...c, 0.16 * k * (1 - f * 0.4))
      }
    }
  }
}

/* What else of the old ship has something to tell gleams a little. */
export function paintGleam(p: Screen, x: number, y: number, c: RGB, t: number): void {
  const e = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(t * 3))
  if (p.fine > 1) {
    ringOf(p, { x, y, rx: 7, ry: 6, dashes: 3, much: 0.4, turned: t * 0.5 }, c, e)
    return
  }
  for (let q = 0; q < 30; q++) {
    if (q % 10 < 4) {
      const a = q / 4.77 + t * 0.5
      p.add(x + Math.cos(a) * 7, y + Math.sin(a) * 6, ...c, e)
    }
  }
}

/* A little dark under a word that lies on a bright disc; `w` is half its breadth. */
export function paintShade(p: Screen, x: number, y: number, w: number, k: number): void {
  for (let j = -10; j <= 10; j++) {
    for (let i = -Math.ceil(w); i <= w; i++) {
      const d = Math.hypot(i / w, j / 10)
      if (d < 1) {
        p.ink(Math.round(x) + i, Math.round(y) + j, EDGE, 0.62 * Math.min(1, (1 - d) * 2.2) * k)
      }
    }
  }
}

/* The gauge a thing would fill, before its word. */
export function paintSign(p: Screen, need: Need, x: number, y: number): void {
  const { rows, c } = SIGNS[need]
  paintCells(p, x, y, { w: rows[0].length, h: rows.length, lit: (i, j) => rows[j]?.[i] === '#' }, c)
}

/* All that can be read of it has been: a tick, after its word or where one would stand. `f`: how far it has come. */
export function paintDone(p: Screen, x: number, y: number, f: number): void {
  const { rows, c, glow } = DONE
  p.glow(x + rows[0].length / 2, y + rows.length / 2, glow, c, 0.7 * Math.sin(f * Math.PI) + 0.12 * f, 5)
  rows.forEach((row, j) => [...row].forEach((v, i) => {
    if (v === '#' && i <= f * row.length) {
      p.ink(x + i + 1, y + j + 1, EDGE, 0.7)
      p.ink(x + i, y + j, c)
    }
  }))
}

/* With more points a cell than this his own arm is drawn to it. */
const OWN_ARM = 2

const STEEL: readonly RGB[] = [[44, 50, 76], [91, 100, 132], [150, 160, 192], [206, 214, 234]]

/* The scanner from near: a grip, a cross-piece and two tines that hold the light between them. */
function fineDevice(p: Screen, x: number, y: number, u: number, v: number): void {
  p.spread(x - 5, y - 5, x + 5, y + 5, 1, (X, Y) => {
    const along = (X - x) * u + (Y - y) * v
    const across = (Y - y) * u - (X - x) * v
    const wide = Math.abs(across)
    const off = along < -2 ? (along > -4.6 ? 0.62 - wide : along > -5 ? 0.4 - wide : -1) : along < -1.2 ? 2.25 - wide : along < 1.3 ? 0.42 - Math.abs(wide - 1.85 + Math.max(0, along) * 0.3) : -1
    return off < 0 ? null : off < 0.15 ? STEEL[0] : STEEL[across * u < 0 ? 3 : along < -2 ? 1 : 2]
  })
}

/* The scanner in his hand: a handle, two tines and a grain of light. From his breast to where the light begins. */
export function paintDevice(p: Screen, bx: number, by: number, x: number, y: number, c: RGB): void {
  const d = Math.hypot(x - bx, y - by) || 1
  const u = (x - bx) / d
  const v = (y - by) / d
  if (p.fine <= OWN_ARM) {
    p.stroke(bx + u * 3, by + v * 3 + 1, x - u * 3, y - v * 3 + 1, [44, 50, 76])
    p.stroke(bx + u * 3, by + v * 3, x - u * 3, y - v * 3, [255, 250, 240])
  }
  for (const s of p.fine > OWN_ARM ? [] : [-1, 1]) {
    p.ink(x - u * 3 - v * 2 * s, y - v * 3 + u * 2 * s, [91, 74, 88])
    p.stroke(x - u * 2 - v * 2 * s, y - v * 2 + u * 2 * s, x + u - v * 2 * s, y + v + u * 2 * s, [120, 130, 164])
  }
  if (p.fine > OWN_ARM) {
    fineDevice(p, x, y, u, v)
  }
  p.glow(x, y, 4, c, 0.9, 3)
}
