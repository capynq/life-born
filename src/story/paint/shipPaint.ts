import { bayer, clamp, type RGB } from '../base/math'
import type { Screen } from '../base/screen'
import { DARK, EDGE, EYE, NOZZLES, SMOKE } from './ship.constants'
import { paintEye } from './eyePaint'
import { HEART_AT, paintHeart } from '../yonder/paint/paintGleam'
import { deck, hit } from './shipDeck'
import { worn, type Wear } from './shipWear'

/* How she stands on the picture. */
export interface Pose {
  x: number
  y: number
  heading: number
  bank: number
  /* Her length in cells. */
  len: number
  /* The bearing of the light. */
  light: number
  main: number
  boost: number
  heat: number
  alpha: number
  /* On bright gas she stays the one dark-edged thing. */
  shade: number
  /* Only what of her lies between these two is there: -1 her stern, 1 her nose. */
  from: number
  to: number
  /* How white with light she is, 0 to 1; it leaves her bow first. */
  lit: number
  /* How much of her star is kept from her. */
  night: number
}

/* All of her, and all that sticks out of her. */
export const WHOLE = { from: -2, to: 2, lit: 0 } as const

export const newPose = (): Pose => ({ x: 0, y: 0, heading: 0, bank: 0, len: 17, light: 0, main: 0, boost: 0, heat: 0, alpha: 1, shade: 0, night: 0, ...WHOLE })

const N = 160
const MID = N / 2
const WINDOW: RGB = [130, 230, 225]
const LAMP: RGB = [255, 110, 80]
const HEAT: RGB = [255, 130, 50]
const FIRE: RGB = [255, 150, 60]
const WHITE: RGB = [236, 244, 255]

export class ShipPaint {
  /* Which cells of her square she covers. */
  private readonly cell = new Uint8Array(N * N)

  paint(s: Screen, p: Pose, w: Wear, t: number): void {
    if (p.alpha <= 0) {
      return
    }
    if (p.shade > 0.02) {
      this.shade(s, p)
    }
    if (p.len < 5) {
      this.speck(s, p)
      return
    }
    this.body(s, p, w)
    if (p.from <= -1 && p.to >= 1) {
      this.lights(s, p, w, t)
    }
  }

  /* So far off she is a spark with a nose. */
  private speck(s: Screen, p: Pose): void {
    const x = Math.round(p.x)
    const y = Math.round(p.y)
    s.ink(x - Math.cos(p.heading) * p.len * 0.4, y - Math.sin(p.heading) * p.len * 0.4, [120, 132, 165], p.alpha)
    s.ink(x, y, [240, 244, 250], p.alpha)
  }

  private shade(s: Screen, p: Pose): void {
    const half = p.len / 2
    const c = Math.cos(p.heading)
    const n = Math.sin(p.heading)
    const thin = Math.cos(p.bank * 0.9)
    const e = Math.ceil(half * 1.9)
    const k = 0.62 / half
    for (let j = -e; j <= e; j++) {
      for (let i = -e; i <= e; i++) {
        if (deck((i * c + j * n) * k, ((-i * n + j * c) * k) / thin)) {
          s.ink(Math.round(p.x) + i, Math.round(p.y) + j, SMOKE, 0.72 * p.shade)
        }
      }
    }
  }

  private body(s: Screen, p: Pose, w: Wear): void {
    const { cell } = this
    const half = p.len / 2
    const reach = Math.min(MID - 2, Math.ceil(half * 1.12) + 1)
    const c = Math.cos(p.heading)
    const n = Math.sin(p.heading)
    const x = Math.round(p.x)
    const y = Math.round(p.y)
    const thin = Math.cos(p.bank * 0.9)
    const lean = Math.sin(p.bank * 0.9)
    const lc = Math.cos(p.light - p.heading)
    const ln = Math.sin(p.light - p.heading)
    const sun = 0.72 * (1 - 0.9 * p.night)
    const own = 0.5 * (1 - 0.35 * p.night)
    cell.fill(0)
    for (let j = -reach; j <= reach; j++) {
      for (let i = -reach; i <= reach; i++) {
        const u = (i * c + j * n) / half
        const v = ((-i * n + j * c) / half + lean * 0.05) / thin
        if (u < p.from || u > p.to || !deck(u, v)) {
          continue
        }
        const nv = hit.nv * thin + lean * 0.75
        const nz = hit.nz * thin - hit.nv * lean * 0.5
        const k = (hit.nu * lc + nv * ln) * sun + nz * own + 0.02
        cell[(j + MID) * N + i + MID] = 1
        s.ink(x + i, y + j, worn(w, u, v, hit.ramp)[clamp(Math.floor(k * 4.2 + 0.25 + bayer(x + i, y + j) * 0.55), 0, 4)], p.alpha)
        if (p.lit > 0) {
          s.ink(x + i, y + j, WHITE, Math.floor(clamp(p.lit * 2 - (u + 1) / 2) * 4 + bayer(x + i, y + j)) / 4)
        }
      }
    }
    for (let j = -reach - 1; j <= reach + 1; j++) {
      for (let i = -reach - 1; i <= reach + 1; i++) {
        const o = (j + MID) * N + i + MID
        if (cell[o] === 0 && cell[o - 1] + cell[o + 1] + cell[o - N] + cell[o + N] > 0) {
          s.ink(x + i, y + j, EDGE, 0.75 * p.alpha)
        }
      }
    }
  }

  private lights(s: Screen, p: Pose, w: Wear, t: number): void {
    const half = p.len / 2
    const c = Math.cos(p.heading) * half
    const n = Math.sin(p.heading) * half
    const thin = Math.cos(p.bank * 0.9)
    const x = Math.round(p.x)
    const y = Math.round(p.y)
    const atX = (u: number, v: number): number => x + u * c - v * thin * n
    const atY = (u: number, v: number): number => y + u * n + v * thin * c
    /* A leg that was bent hangs out of her. */
    if (w.gone.legs > 0.3) {
      const u = -0.95 - 0.2 * w.gone.legs
      const v = -0.5 + Math.sin(t * 1.3) * 0.08
      s.stroke(atX(-0.5, -0.3), atY(-0.5, -0.3), atX(u, v), atY(u, v), DARK[4], p.alpha)
      s.ink(Math.round(atX(u, v)), Math.round(atY(u, v)), EDGE, p.alpha)
    }
    /* The light behind the glass, and a small lamp on the good wing that breathes. */
    s.glow(atX(0.36, 0), atY(0.36, 0), p.len * 0.42, WINDOW, 0.4 * p.alpha * (1 - 0.8 * w.mist) * (1 - 0.5 * w.gone.window * (1 + 0.5 * Math.sin(t * 2.7))), 4)
    s.glow(atX(-0.05, -0.68), atY(-0.05, -0.68), 3 + p.len * 0.08, LAMP, 0.75 * (0.5 + 0.5 * Math.sin(t * 2.1)) ** 2 * p.alpha, 3)
    if (w.eye) {
      paintEye(s, atX(EYE.at, 0), atY(EYE.at, 0), p.len * 0.055, p.alpha, t)
    }
    if (w.heart) {
      paintHeart(s, atX(HEART_AT, 0), atY(HEART_AT, 0), p.len * 0.05, p.alpha, t)
    }
    if (p.heat > 0) {
      s.glow(x, y, p.len * 0.9, HEAT, p.heat * 0.6, 5)
    }
  }
}

/* The three flames; the mended nozzle's is short and uneven while the engine is hurt. */
export function paintFlames(s: Screen, p: Pose, w: Wear, t: number): void {
  if (p.main < 0.03 || p.len < 5 || p.alpha <= 0 || p.from > -1) {
    return
  }
  const half = p.len / 2
  const c = Math.cos(p.heading)
  const n = Math.sin(p.heading)
  const thin = Math.cos(p.bank * 0.9)
  NOZZLES.forEach((q, i) => {
    const x = p.x + (q.u * c - q.v * thin * n) * half
    const y = p.y + (q.u * n + q.v * thin * c) * half
    const sick = q.weak ? 1 - 0.8 * w.gone.engine * (1.3 - 0.6 * w.cough) : 1
    const long = half * (0.75 + p.boost * 1.1) * q.k * clamp(sick) * p.main * (0.95 + 0.05 * Math.sin(t * 5 + i * 2))
    s.glow(x - c * long * 0.4, y - n * long * 0.4, half * (0.85 + p.boost * 0.5) * q.k, FIRE, 0.6 * p.main, 5)
    flame(s, p, x, y, long, Math.max(0.8, half * 0.13 * q.k))
  })
}

function flame(s: Screen, p: Pose, x: number, y: number, long: number, wide: number): void {
  const c = Math.cos(p.heading)
  const n = Math.sin(p.heading)
  const blue = p.boost > 0.4 ? 220 : 160
  for (let k = 0; k <= long; k += 0.7) {
    const f = k / Math.max(1, long)
    const w = wide * (1 - f) ** 0.7
    for (let a = -w; a <= w; a += 0.7) {
      const hot = 1 - f * 1.05 - (Math.abs(a) / (w + 0.01)) * 0.35
      s.add(x - c * k - n * a, y - n * k + c * a, 255, 110 + 135 * clamp(hot * 1.4), 30 + blue * clamp(hot * 1.25 - 0.15), clamp(0.35 + hot))
    }
  }
}
