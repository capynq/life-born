import { clamp, hash, smooth } from '../../base/math'
import { CRACK, DARK, GLASS, HOLE, PATCH, POD, RUST, SHELL, SOOT } from '../../paint/ship.constants'
import { worn, type Wear } from '../../paint/shipWear'
import { DOME, EMBERS_AT, NOTHING, PANEL, RING, SUIT, VISOR } from './near.constants'
import { inkOf, line, rough, type Dab, type Painter } from './skin'

const [shell, pod, rust, dark, hole, patch, soot, glass, crack, suit, ring, visor, panel] = [SHELL, POD, RUST, DARK, HOLE, PATCH, SOOT, GLASS, CRACK, SUIT, RING, VISOR, PANEL].map(inkOf)

/* A row of rivets along a seam: `d` off it, `at` along it. */
function rivets(d: number, at: number, every = 0.036, size = 0.0068): number {
  const e = (at / every - Math.floor(at / every) - 0.5) * every
  return Math.max(0, 1 - Math.hypot(d, e) / size)
}

function seam(dab: Dab, d: number, at: number): void {
  const g = line(d, 0.006)
  dab.high -= g * 0.55
  dab.tone -= g * 0.32
  dab.high += rivets(Math.abs(d) - 0.017, at) * 0.7
}

/* The more an engine has burnt, the farther its soot reaches forward over what is near it. */
function sooty(dab: Dab, u: number, v: number, back: number, burnt: number): void {
  const reach = (back - u) / 0.34 + burnt * 1.5 - 0.35
  const s = clamp(reach + (rough(u * 5, v * 11, 61) - 0.5) * 1.3)
  if (s > 0.62 && dab.is !== hole) {
    dab.is = soot
  }
  dab.tone -= s * 0.34
}

/* The hull: plates and seams, a mended side with a weld about it, a pipe down her back, a hatch, slits over the engine. */
export function hullPainter(wear: Wear): Painter {
  return (dab, [u, v, z], _s, t) => {
    const top = z > 0
    const inside = ((u - DOME.u) / DOME.a) ** 2 + (v / DOME.b) ** 2
    if (top && inside < 0.94) {
      dab.is = NOTHING
      return
    }
    const mended = top && u > -0.42 && u < 0.02 && v > 0.055
    const field = Math.floor((u + 1) / 0.17)
    const about = t * 14 + (field & 1) * 0.5
    dab.is = mended ? rust : u < -0.74 || Math.abs(u + 0.5) < 0.034 ? dark : shell
    dab.tone = (hash(field * 31 + Math.floor(about), 71) - 0.5) * 0.13 + (rough(u * 7, v * 9, 51) - 0.5) * 0.18
    if (mended) {
      const r = rough(u * 9, v * 12, 41)
      dab.high = r * 0.7
      dab.tone = (r - 0.5) * 0.55
      const rim = Math.min(u + 0.42, 0.02 - u, v - 0.055)
      if (rim < 0.02) {
        dab.is = patch
        dab.high = line(rim - 0.01, 0.012) * (0.9 + 0.5 * Math.sin((u + v) * 330))
      }
      dab.high += rivets(rim - 0.042, u + v, 0.05, 0.009)
    } else {
      seam(dab, ((u + 1) / 0.17 - field - 0.5) * 0.17, v)
      const side = (about - Math.floor(about) - 0.5) * 0.17
      seam(dab, side, u)
    }
    if (top && !mended && dab.is === shell) {
      const ramp = worn(wear, u, v, SHELL)
      if (ramp !== SHELL) {
        dab.is = inkOf(ramp)
        dab.high += rough(u * 14, v * 14, 45) * 0.5
      }
      stripes(dab, u, v)
    }
    if (inside < 1.22 && top) {
      dab.is = inside > 1.16 || inside < 1 ? dark : pod
      dab.high = inside < 1.08 ? 0.8 : 0.3
      dab.tone = 0.06
    }
    if (top) {
      fittings(dab, u, v)
    }
    sooty(dab, u, v, -0.62, wear.gone.engine)
  }
}

/* Two old stripes over her left shoulder, rubbed off in places. */
function stripes(dab: Dab, u: number, v: number): void {
  const at = v + 0.27 + u * 0.05
  if (u > -0.44 && u < 0.62 && (Math.abs(at) < 0.018 || Math.abs(at + 0.04) < 0.007) && rough(u * 13, v * 30, 47) > 0.36) {
    dab.is = ring
    dab.tone = -0.08
  }
}

function fittings(dab: Dab, u: number, v: number): void {
  if (u > -0.47 && u < 0.06 && Math.abs(v) < 0.026) {
    dab.is = pod
    dab.high = Math.sqrt(1 - (v / 0.026) ** 2) * 1.6 + (Math.abs((((u + 1) * 12) % 1) - 0.5) < 0.09 ? 0.8 : 0)
    dab.tone = -0.02
  }
  const d = Math.hypot(u + 0.2, v + 0.13)
  if (d < 0.072) {
    dab.is = pod
    dab.high = d > 0.058 ? 1 : line(v + 0.13, 0.012) * (d < 0.034 ? 1.4 : 0)
    dab.tone = d > 0.066 ? -0.3 : 0.1
  }
  if (u > -0.69 && u < -0.55 && Math.abs(v) < 0.15) {
    const slit = (u + 0.69) / 0.028
    const f = slit - Math.floor(slit)
    dab.is = f < 0.45 ? hole : dark
    dab.high = f < 0.45 ? 0 : 0.9
    dab.tone = f < 0.45 ? -0.2 : 0.15
  }
  const nose = Math.hypot(u - 0.86, v)
  if (nose < 0.035) {
    dab.is = nose < 0.022 ? glass : dark
    dab.high = 0.8
  }
}

/* A pod beside her: rings of plates, its end burnt dark. The right one is made of what was at hand. */
export function podPainter(right: boolean, burnt: number): Painter {
  return (dab, [u, v], s, t) => {
    const r = rough(u * 10, t * 9, right ? 43 : 53)
    dab.is = u < (right ? -0.66 : -0.68) ? dark : right ? rust : pod
    dab.tone = (r - 0.5) * (right ? 0.55 : 0.2)
    dab.high = right ? r * 0.7 : 0
    seam(dab, ((s * 5) % 1 - 0.5) * 0.15, t)
    if (right && s > 0.34 && s < 0.52 && t > 0.12 && t < 0.36) {
      dab.is = patch
      dab.high = Math.min(s - 0.34, 0.52 - s) < 0.02 ? 1 : 0.4
      dab.tone = 0
    }
    if (!right && s > 0.72 && s < 0.78) {
      dab.is = ring
    }
    sooty(dab, u, v, -0.58, right ? burnt : burnt * 0.3)
  }
}

/* Her left wing, with the plates it has lost: one looks through between its ribs. */
export function wingPainter(wear: Wear, below: boolean): Painter {
  const lost = wear.side < 0 ? wear.gone.fins : 0
  return (dab, [u, v], s, t) => {
    const back = -0.52 + v * 0.14
    const torn = (u - back) / 0.6 + (0.62 + v) * 0.6 + (rough(u * 9, v * 9, 57) - 0.5) * 0.7
    const rib = Math.abs((((-v + 0.03) * 7.5) % 1) - 0.5) < 0.085 || Math.abs(s - 0.42) < 0.03
    if (torn < lost * 1.55) {
      dab.is = rib && torn > lost * 0.62 - 0.1 ? dark : NOTHING
      dab.high = 1
      return
    }
    dab.is = below ? dark : pod
    dab.tone = (rough(u * 7, v * 8, 55) - 0.5) * 0.24 - (v > -0.36 ? 0.16 * smooth(-0.36, -0.28, v) : 0)
    if (torn < lost * 1.55 + 0.07) {
      dab.is = soot
      dab.high = 0.6
      return
    }
    if (!below && worn(wear, u, v, POD) === PATCH) {
      dab.is = patch
    }
    seam(dab, (((-v * 5) % 1) - 0.5) * 0.2, u)
    seam(dab, s - 0.72, v)
    if (!below && s > 0.76 && t > 0.3 && t < 0.86) {
      dab.is = ring
      dab.tone = -0.04
    }
  }
}

export const strutPainter: Painter = (dab, _at, s, t) => {
  dab.is = dark
  dab.tone = 0.08
  dab.high = Math.abs(((s * 6) % 1) - 0.5) < 0.1 ? 1 : Math.abs(((t * 4) % 1) - 0.5) < 0.08 ? 0.5 : 0
}

/* The bell of a nozzle, outside in rings and inside red with what still glows. */
export const bellPainter: Painter = (dab, _at, s) => {
  dab.is = dark
  dab.high = Math.abs(((s * 4) % 1) - 0.5) < 0.12 ? 1 : 0
  dab.tone = -s * 0.1
}

export const emberPainter = (heat: number): Painter => (dab, _at, s, t) => {
  const r = rough(s * 7, t * 12, 63)
  dab.is = EMBERS_AT
  dab.tone = clamp((1 - s) * 1.1 * heat + (r - 0.5) * 0.7 * heat, 0, 1)
}

/* The tub under the dome: a dark floor, and lights on the panel before the pilot. */
export const tubPainter: Painter = (dab, [u, v, z]) => {
  dab.is = dark
  dab.tone = -0.14 + (z > 0.12 ? 0.1 : 0)
  dab.high = line(((z * 30) % 1) - 0.5, 0.2) * 0.4
  const a = Math.floor(v / 0.021)
  const b = Math.floor(z / 0.021)
  if (u > DOME.u + 0.12 && z > 0.03 && z < 0.15 && Math.abs(v) < 0.12) {
    dab.is = hash(a * 17 + b * 131, 73) < 0.42 && v / 0.021 - a < 0.7 && z / 0.021 - b < 0.7 ? panel : dark
    dab.tone = dab.is === panel ? 0.35 + 0.6 * hash(a * 13 + b * 7, 74) : -0.2
  }
}

const CRACKS = [0.35, 1.5, 2.6, 3.9, 5.3] as const

/* Fine cracks that run out in steps from where the stone hit, and a star of splinters there. */
function crackAt(u: number, v: number, much: number): boolean {
  const a = u - DOME.u - 0.05
  const b = v + 0.045
  const d = Math.hypot(a, b)
  if (much < 0.05 || d > 0.06 + much * 0.5) {
    return false
  }
  if (d < 0.009) {
    return true
  }
  return CRACKS.some((way, k) => {
    const long = (0.06 + much * 0.5) * (0.55 + 0.45 * hash(k, 77))
    const at = d / 0.028
    const n = Math.floor(at)
    const bend = (hash(n + k * 50, 78) - 0.5) * (1 - at + n) + (hash(n + 1 + k * 50, 78) - 0.5) * (at - n)
    const c = Math.cos(way)
    const s = Math.sin(way)
    return d < long && a * c + b * s > 0 && Math.abs(-a * s + b * c - bend * 0.03) < 0.0052 * (1 - (0.6 * d) / long)
  })
}

/* The dome itself: three bars of a frame, and the cracks of the stone that hit it. */
export const domePainter = (wear: Wear): Painter => (dab, [u, v]) => {
  const bar = Math.abs(u - DOME.u + 0.06) < 0.0085 || (Math.abs(v) < 0.007 && u < DOME.u - 0.05)
  dab.is = bar ? pod : glass
  dab.high = bar ? 1 : 0
  if (!bar && crackAt(u, v, wear.gone.window)) {
    dab.is = crack
    dab.tone = 1
  }
}

const UP = { c: Math.cos(1.2), s: Math.sin(1.2) } as const

/* His helmet, whose glass looks along `u`, and his suit with an orange ring at the neck. */
export const helmetPainter: Painter = (dab, [u, v, z]) => {
  const l = Math.hypot(u, v, z) || 1
  /* He looks up, out of his dome. */
  const [a, b, c] = [(u * UP.c + z * UP.s) / l, v / l, (z * UP.c - u * UP.s) / l]
  const face = Math.hypot(b * 0.86, c * 1.08)
  if (a > 0 && face < 0.72) {
    dab.is = face > 0.62 ? pod : visor
    dab.tone = face > 0.62 ? 0.1 : -0.1 + c * 0.4 + (Math.hypot(b + 0.26, c - 0.3) < 0.13 ? 0.6 : 0)
    dab.high = face > 0.62 ? 1 : 0
    return
  }
  dab.is = suit
  dab.high = Math.abs(b) < 0.1 ? 0.5 : 0
}

export const suitPainter: Painter = (dab, [u, v, z]) => {
  dab.is = z > 0.115 ? ring : Math.abs(Math.abs(v) - 0.05) < 0.012 && u > 0.2 ? pod : suit
  dab.tone = -0.06
}
