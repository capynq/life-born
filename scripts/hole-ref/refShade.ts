import { discFlux } from '../../src/render/closeHoleOrbit'
import { LENS_DISTANCE } from '../../src/render/closeHoleLens'
import { JET, JET_COLOR_GAIN, JET_GAIN, JET_PRESENCE, JET_RAMP, jetBeaming } from '../../src/render/closeHoleJet'
import { discTone, HOT_RAMP, TONE, toneT } from '../../src/render/closeHoleShade'
import { C, PALETTE_RGB } from '../../src/render/palette'
import { refRedshift } from './trace'
import { F_CAPTURED, F_DEFLECTION, F_JET_BACK, F_JET_FRONT, F_LZ, F_ORDER, F_R, rayIndex, type RayGrid } from './rays'

/* Reference picture from traced rays, in continuous colour: the same tone curve and palette stops as the game, but no
   dither, no table, no point-source shortcut. Background stars are one-pixel squares on the source plane, sampled
   through each ray's own deflection, so arcs and the Einstein ring come out of the trace. */

export interface Star {
  x: number
  y: number
  color: number
}

export interface ShotCase {
  name: string
  lambda: number
  jet: number
}

function rgbOf(index: number): [number, number, number] {
  return [PALETTE_RGB[index * 3], PALETTE_RGB[index * 3 + 1], PALETTE_RGB[index * 3 + 2]]
}

function rampRgb(ramp: readonly number[], t: number, cap: number): [number, number, number] {
  const s = Math.max(0, Math.min(cap, t * (ramp.length - 1)))
  const i = Math.min(ramp.length - 2, Math.floor(s))
  const w = Math.min(1, s - i)
  const a = rgbOf(ramp[i])
  const b = rgbOf(ramp[i + 1])
  return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w]
}

export function starMap(stars: readonly Star[]): Map<number, number> {
  const m = new Map<number, number>()
  for (const s of stars) {
    m.set(Math.floor(s.y) * 100000 + Math.floor(s.x), s.color)
  }
  return m
}

function background(free: RayGrid, x: number, y: number, p: number, q: number, stars: Map<number, number>): [number, number, number] {
  const spec = free.spec
  const o = rayIndex(spec, x, y, p, q)
  if (free.data[o + F_CAPTURED] === 1) {
    return rgbOf(C.void)
  }
  const scale = spec.size / (3 * Math.sqrt(3))
  const dx = x + (p + 0.5) / spec.sub - spec.cx
  const dy = y + (q + 0.5) / spec.sub - spec.cy
  const rho = Math.hypot(dx, dy)
  const ys = rho - scale * LENS_DISTANCE * free.data[o + F_DEFLECTION]
  const star = stars.get(Math.floor(spec.cy + (dy / rho) * ys) * 100000 + Math.floor(spec.cx + (dx / rho) * ys))
  return star === undefined ? rgbOf(C.void) : rgbOf(star)
}

/* grid stops at the opaque disc; free is the same rays with no disc, for the sky behind a faded or absent disc. */
export function shadeReference(grid: RayGrid, free: RayGrid, c: ShotCase, stars: Map<number, number>, scaleUp: number): Uint8Array {
  const { spec, data } = grid
  const sub = spec.sub
  const tone = discTone(c.lambda)
  const sense = c.lambda < 0 ? -1 : 1
  const beam = jetBeaming((80 * Math.PI) / 180)
  const voidRgb = rgbOf(C.void)
  const W = spec.w * scaleUp
  const out = new Uint8Array(W * spec.h * scaleUp * 4)
  for (let y = 0; y < spec.h; y++) {
    for (let x = 0; x < spec.w; x++) {
      let r = 0
      let g = 0
      let b = 0
      for (let q = 0; q < sub; q++) {
        for (let p = 0; p < sub; p++) {
          const o = rayIndex(spec, x, y, p, q)
          let col: [number, number, number]
          if (data[o + F_ORDER] >= 0 && tone.on) {
            const rr = data[o + F_R]
            const gg = refRedshift(rr, data[o + F_LZ], sense)
            const t = toneT(Math.log10(discFlux(rr) * gg * gg * gg * gg), tone)
            if (t < 0) {
              const a = Math.max(0, 1 + t / TONE.fade)
              const m = rgbOf(HOT_RAMP[0])
              const bg = background(free, x, y, p, q, stars)
              col = [bg[0] + (m[0] - bg[0]) * a, bg[1] + (m[1] - bg[1]) * a, bg[2] + (m[2] - bg[2]) * a]
            } else {
              col = rampRgb(HOT_RAMP, t, tone.cap)
            }
          } else if (data[o + F_ORDER] >= 0 || !tone.on) {
            col = background(free, x, y, p, q, stars)
          } else {
            col = data[o + F_CAPTURED] === 1 ? voidRgb : background(grid, x, y, p, q, stars)
          }
          if (c.jet > 0) {
            const v = c.jet * JET_GAIN * (data[o + F_JET_FRONT] * beam.front + data[o + F_JET_BACK] * beam.back)
            if (v > 0) {
              const jc = rampRgb(JET_RAMP, v * JET_COLOR_GAIN, JET_RAMP.length - 1)
              const a = Math.min(1, JET_PRESENCE * v)
              col = [col[0] + (jc[0] - col[0]) * a, col[1] + (jc[1] - col[1]) * a, col[2] + (jc[2] - col[2]) * a]
            }
          }
          r += col[0]
          g += col[1]
          b += col[2]
        }
      }
      const n = sub * sub
      for (let yy = 0; yy < scaleUp; yy++) {
        for (let xx = 0; xx < scaleUp; xx++) {
          const k = ((y * scaleUp + yy) * W + x * scaleUp + xx) * 4
          out[k] = Math.round(r / n)
          out[k + 1] = Math.round(g / n)
          out[k + 2] = Math.round(b / n)
          out[k + 3] = 255
        }
      }
    }
  }
  return out
}

export const JET_SHAPE = { z0: JET.z0, zMax: JET.zMax, w0: JET.w0, slope: JET.slope }
