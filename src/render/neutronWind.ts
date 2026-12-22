import type { Framebuffer } from './framebuffer'
import { COS_T, equatorHalf, SIN_T, toScreen, type NsFrame, type Vec } from './neutronFrame'
import { EMBER_RING, FIELD_LIGHT } from './remnant.constants'
import { band, ease01, lit, litAt, sinTurn, TAU, thr, TURN, wrap01 } from './remnantPaint'

/* What lies in a neutron star's equator and along its spin axis: the hoops and plumes of light a newborn throws off, and the ember ring left of the companion a spun-up one swallowed. The equator is a plane seen at the star's tilt, so a pixel maps straight to a radius and an angle in it. */

const HOOP = { from: 2.4, width: 0.1, count: 2, cut: 0.12, span: 0.2, emit: 0.2, back: 0.85 }
const WAVE = { wide: 0.035, fine: 0.025, reach: 0.06 }
/* The most equatorHalf adds. */
const EDGE_HALF = 0.45 / SIN_T + 0.45
const INNER_HOOP = { at: 2.15, half: 0.3, light: 1.05, seed: 0.4 }
const PLUME = { length: 0.95, root: 0.2, open: 0.09, bend: 0.09, step: 0.7, cut: 0.12, span: 0.25, emit: 0.15 }
export const RING = { from: 1.75, to: 3.1, cut: 0.1, span: 0.2, emit: 0.14, gap: [0.42, 0.56] as const }
const RING_BAND: readonly [number, number] = [1.6, 3]

const RADIAN = TURN / TAU

type EquatorPaint = (o: number, x: number, y: number, r: number, u: number, e: number) => void

/* Every pixel of one half of the equator between two radii, with its radius in px and its angle in 256ths of a turn. The equator is an ellipse on the screen, so a row's stretch of it is solved, not searched. */
function overEquator(fb: Framebuffer, f: NsFrame, from: number, to: number, near: boolean, paint: EquatorPaint): void {
  const { cos, sin } = f
  const flat = 1 / (SIN_T * SIN_T)
  const a = cos * cos + sin * sin * flat
  const b = cos * sin * (1 - flat)
  const c = sin * sin + cos * cos * flat
  const h = to * Math.sqrt(sin * sin + cos * cos * SIN_T * SIN_T) + 1
  const hidden = f.R * f.R
  const least = from * from
  for (let y = Math.max(0, Math.floor(f.cy - h)); y <= Math.min(fb.height - 1, f.cy + h); y++) {
    const dy = y + 0.5 - f.cy
    const root = b * b * dy * dy - a * (c * dy * dy - to * to)
    if (root < 0) {
      continue
    }
    const w = Math.sqrt(root) / a
    const mid = (-b * dy) / a
    const x1 = Math.min(fb.width - 1, Math.floor(f.cx + mid + w))
    for (let x = Math.max(0, Math.floor(f.cx + mid - w)); x <= x1; x++) {
      const dx = x + 0.5 - f.cx
      const v = dy * cos - dx * sin
      if (v > 0 !== near || (!near && dx * dx + dy * dy < hidden)) {
        continue
      }
      const u = dx * cos + dy * sin
      const e = v / SIN_T
      const r2 = u * u + e * e
      if (r2 >= least && r2 <= to * to) {
        paint(y * fb.width + x, x, y, Math.sqrt(r2), u, e)
      }
    }
  }
}

function angleOf(u: number, e: number): number {
  return Math.atan2(e, u) * RADIAN
}

const at: Vec = [0, 0, 0]

interface Hoop {
  r: number
  half: number
  light: number
  seed: number
}

const hoopScale = new Float32Array(TURN * (HOOP.count + 1))
const hoopHalf = new Float32Array(TURN * (HOOP.count + 1))
const hoopLight = new Float32Array(TURN * (HOOP.count + 1))

/* On the map a hoop is a few pixels round, so its angles are worked out where they are lit instead of all round. */
const BAKED_FROM_R = 4

function hoopAt(f: NsFrame, h: Hoop, o: number, a: number): void {
  hoopScale[o] = 1 / (1 + WAVE.wide * sinTurn(a * 5 + h.seed) + WAVE.fine * sinTurn(a * 8 - h.seed))
  hoopHalf[o] = equatorHalf(h.half, sinTurn(a + 64), sinTurn(a))
  const knot = 0.8 + 0.2 * sinTurn(a * 9 + h.seed * 2) + 0.16 * sinTurn(a * 4 - f.t * TURN + h.seed)
  hoopLight[o] = h.light * knot * (0.86 + 0.3 * sinTurn(a + 0.6 * RADIAN + 64))
}

/* The far half is always drawn first, and works out the hoops for both. */
export function drawNebula(fb: Framebuffer, f: NsFrame, length: number, strength: number, near: boolean): void {
  const L = length * 1.02
  const hoops: Hoop[] = [{ r: f.R * INNER_HOOP.at, half: Math.max(0.5, f.R * INNER_HOOP.half), light: INNER_HOOP.light, seed: INNER_HOOP.seed * RADIAN }]
  for (let q = 0; q < HOOP.count; q++) {
    const g = wrap01(f.t + q / HOOP.count)
    const from = f.R * HOOP.from
    hoops.push({ r: from + (L - from) * g, half: Math.max(0.5, L * HOOP.width * (0.4 + g)), light: Math.min(1, g * 5) * Math.min(1, (1 - g) * 1.6) * (0.82 - 0.3 * g), seed: q * 1.7 * RADIAN })
  }
  const share = strength * (near ? 1 : HOOP.back)
  const baked = f.R >= BAKED_FROM_R
  if (baked && !near) {
    hoops.forEach((h, q) => {
      for (let a = 0; a < TURN; a++) {
        hoopAt(f, h, q * TURN + a, a)
      }
    })
  }
  const count = hoops.length
  overEquator(fb, f, 0, L * (1 + WAVE.reach) + EDGE_HALF, near, (at, x, y, r, u, e) => {
    let a = -1
    for (let q = 0; q < count; q++) {
      const h = hoops[q]
      const span = h.half + EDGE_HALF + h.r * WAVE.reach
      if (r > h.r + span || r < h.r - span) {
        continue
      }
      a = a < 0 ? angleOf(u, e) & (TURN - 1) : a
      const o = q * TURN + a
      if (!baked) {
        hoopAt(f, h, o, a)
      }
      const off = Math.abs(r * hoopScale[o] - h.r)
      const half = hoopHalf[o]
      if (off > half) {
        continue
      }
      const v = share * hoopLight[o] * (1 - (0.6 * off) / half)
      if (v > HOOP.cut + HOOP.span * thr(x, y)) {
        litAt(fb, at, band(FIELD_LIGHT, v * 0.95, x, y), HOOP.emit * v)
      }
    }
  })
  drawPlume(fb, f, L * PLUME.length, strength, near)
}

function drawPlume(fb: Framebuffer, f: NsFrame, length: number, strength: number, near: boolean): void {
  toScreen(f, 0, 0, near ? 1 : -1, at)
  const ux = at[0] / COS_T
  const uy = at[1] / COS_T
  const end = length * COS_T
  for (let z = f.R; z < end; z += PLUME.step) {
    const w = f.R * PLUME.root + z * PLUME.open
    const bend = PLUME.bend * z * Math.sin((z / end) * 5 - f.t * TAU)
    const light = strength * (1 - z / end) * (0.65 + 0.35 * sinTurn(((z / end) * 3 - f.t * 4) * TURN))
    for (let b = -w; b <= w; b += PLUME.step) {
      const x = Math.floor(f.cx + ux * z - uy * (b + bend))
      const y = Math.floor(f.cy + uy * z + ux * (b + bend))
      const v = light * (1 - (0.6 * Math.abs(b)) / w)
      if (v > PLUME.cut + PLUME.span * thr(x, y)) {
        lit(fb, x, y, band(FIELD_LIGHT, v * 0.95, x, y), PLUME.emit * v)
      }
    }
  }
}

export function drawEmberRing(fb: Framebuffer, f: NsFrame, strength: number, near: boolean): void {
  const share = strength * ease01(RING_BAND[0], RING_BAND[1], f.R)
  if (share <= 0) {
    return
  }
  const from = f.R * RING.from
  const span = f.R * RING.to - from
  overEquator(fb, f, from, from + span, near, (o, x, y, r, u, w) => {
    const a = angleOf(u, w)
    const e = (r - from) / span
    const pace = Math.round(1 + (1 - e) * 3)
    const gap = e > RING.gap[0] && e < RING.gap[1] ? 0.4 : 0
    const v = share * (0.78 - 0.45 * e + 0.2 * sinTurn(a * 2 - f.t * TURN * pace + e * 9 * RADIAN) - gap)
    if (v > RING.cut + RING.span * thr(x, y)) {
      litAt(fb, o, band(EMBER_RING, v, x, y), RING.emit * v)
    }
  })
}
