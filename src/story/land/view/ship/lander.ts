import { mix, type RGB } from '../../../base/math'
import type { Screen } from '../../../base/screen'
import { paintEye } from '../../../paint/eyePaint'
import { HEART_AT, paintHeart } from '../../../yonder/paint/paintGleam'
import { DARK, EDGE, EYE } from '../../../paint/ship.constants'
import type { Wear } from '../../../paint/shipWear'
import { FORE } from '../../ground/ground.constants'
import { SHIP } from '../../land.constants'
import { paintHatch } from '../../near/fineHatch'
import { BEACON, BENT, FEET, GLOW_IN, LAMP, PANE, SCORCH, SPREAD, THICK } from './lander.constants'
import { Hull, slip, type Frame, type Stand } from './hull'
import { pool } from '../pool'

export interface Foot {
  x: number
  y: number
}

/* Where her feet reach the ground, about her middle, in cells along the ground. */
export function footSpots(heading: number, len: number): Foot[] {
  const c = Math.cos(heading)
  const n = Math.sin(heading)
  const half = len / 2
  return FEET.map(([u, v]) => ({ x: (u * SPREAD.u * c - v * SPREAD.v * n) * half, y: (u * SPREAD.u * n + v * SPREAD.v * c) * half }))
}

function frameOf(s: Stand): Frame {
  const half = s.len / 2
  return {
    s, half, fore: mix(1, FORE, s.tilt), thick: half * THICK * s.tilt, c: Math.cos(s.heading), n: Math.sin(s.heading), x: Math.round(s.x), y: Math.round(s.y - s.z),
    thin: Math.cos(s.bank * 0.8), lean: Math.sin(s.bank * 0.8), down: footSpots(s.heading, s.len)[BENT].x < 0 ? -1 : 1,
  }
}

/* One leg in three strokes; a bent one has a knee where there was none. */
function leg(p: Screen, f: Frame, k: number, foot: Foot, weak: number): void {
  const { s, half, fore, c, n } = f
  const [u, v] = FEET[k]
  const hx = (u * 0.8 * c - v * 0.7 * n) * half
  const hy = (u * 0.8 * n + v * 0.7 * c) * half
  const bent = k === BENT ? weak : 0
  const fx = s.x + mix(hx, foot.x, s.legs) * (1 + 0.35 * bent)
  const fy = f.y + mix(hy, foot.y, s.legs) * fore + SHIP.leg * s.legs * (1 - 0.3 * bent * (s.z > 3 ? 1 : 0))
  const ax = s.x + hx
  const ay = f.y + hy * fore - 1 + slip(f, hx)
  const kx = mix(ax, fx, 0.5) + Math.sign(foot.x) * 7 * bent
  const ky = mix(ay, fy, 0.5) - 5 * bent
  const strokes: [number, RGB][] = [[-1, DARK[0]], [1, DARK[1]], [0, bent > 0.25 ? SCORCH : DARK[4]]]
  for (const [e, ink] of strokes) {
    p.stroke(ax + e, ay, kx + e, ky, ink)
    p.stroke(kx + e, ky, fx + e, fy, ink)
  }
  for (let i = -2; i <= 2; i++) {
    p.ink(Math.round(fx) + i, Math.round(fy), DARK[Math.abs(i) === 2 ? 2 : 3])
    p.ink(Math.round(fx) + i, Math.round(fy) + 1, EDGE, 0.8)
  }
}

const hull = new Hull()

/* The place on her metal nearest inward of one about her middle, as she was last drawn. */
export const onHull = (x: number, y: number): Foot => hull.onto(x, y)

function legs(p: Screen, f: Frame, front: boolean, weak: number): void {
  if (f.s.legs < 0.05) {
    return
  }
  footSpots(f.s.heading, f.s.len).forEach((foot, k) => {
    if (foot.y > 0 === front) {
      leg(p, f, k, foot, weak)
    }
  })
}

/* The hatch toward the viewer: warm light and a short ladder. */
function hatch(p: Screen, f: Frame): void {
  const { door, z } = f.s
  if (door < 0.02) {
    return
  }
  const y0 = f.y + Math.round(f.half * 0.26)
  const long = Math.round(door * (z + f.half * 0.05))
  if (p.fine > 1) {
    paintHatch(p, f.x, y0, door, long)
    pool(p, f.x, y0 + long, 16, LAMP, 0.35 * door, 4)
    return
  }
  for (let j = -3; j <= 1; j++) {
    for (let i = -2; i <= 2; i++) {
      p.set(f.x + i, y0 + j, 255, 214 - Math.abs(i) * 18, 140, door)
    }
  }
  for (let j = 2; j <= long; j++) {
    p.ink(f.x - 2, y0 + j, DARK[3])
    p.ink(f.x + 2, y0 + j, DARK[2])
    for (let i = -1; i <= 1 && j % 2 === 0; i++) {
      p.ink(f.x + i, y0 + j, DARK[4])
    }
  }
  pool(p, f.x, y0 + long, 16, LAMP, 0.35 * door, 4)
}

function spotOf(f: Frame, u: number, v: number, z: number): [number, number] {
  const x = (u * f.c - v * f.thin * f.n) * f.half
  return [f.x + x, f.y + (u * f.n + v * f.thin * f.c) * f.half * f.fore - z + slip(f, x)]
}

/* The middle of her window in the picture. */
export function windowOf(s: Stand): [number, number] {
  const f = frameOf(s)
  return spotOf(f, 0.36, 0, f.thick * 1.2)
}

function lamps(p: Screen, f: Frame, wear: Wear, t: number): void {
  const at = (u: number, v: number, z: number): [number, number] => spotOf(f, u, v, z)
  const beat = 0.5 + 0.5 * Math.sin(t * 2.1)
  p.glow(...at(0.36, 0, f.thick * 1.2), f.s.len * 0.4, PANE, 0.34 * (1 - 0.8 * wear.mist) * (1 - f.s.home), 4)
  p.glow(...at(-0.05, -0.68, f.thick * 0.7), 3 + f.s.len * 0.08, BEACON, 0.75 * beat * beat, 3)
  if (wear.eye) {
    const [x, y] = at(EYE.at, 0, f.thick * 0.9)
    paintEye(p, x, y, f.s.len * 0.055, 1, t)
  }
  if (wear.heart) {
    paintHeart(p, ...at(HEART_AT, 0, f.thick), f.s.len * 0.05, 1, t)
  }
  if (f.s.heat > 0) {
    p.glow(f.x, f.y, f.s.len * 0.95, GLOW_IN, f.s.heat * 0.55, 5)
  }
}

/* The same ship seen aslant: her deck raised to a body, so that she may turn any way over the ground. */
export function paintLander(p: Screen, s: Stand, wear: Wear, t: number): void {
  const f = frameOf(s)
  legs(p, f, false, wear.gone.legs)
  hull.paint(p, f, wear)
  legs(p, f, true, wear.gone.legs)
  hatch(p, f)
  lamps(p, f, wear, t)
}
