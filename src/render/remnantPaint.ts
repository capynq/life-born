import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { PALETTE_RGB } from './palette'

/* What the black hole and neutron star painters share: a ramp pick with flat bands, a lit pixel, and lookup tables for the curves they read per pixel. */

export const TAU = 2 * Math.PI
export const TURN = 256
const SEAM = 0.55
const GAUSS_STEPS = 64
const GAUSS_END = 4
const PAL = Float32Array.from(PALETTE_RGB, (v) => v / 255)

export const SIN = Float32Array.from({ length: TURN }, (_, k) => Math.sin((k / TURN) * TAU))
const GAUSS = Float32Array.from({ length: GAUSS_STEPS * GAUSS_END + 1 }, (_, k) => Math.exp(-((k / GAUSS_STEPS) ** 2)))

/* sin of an angle given in 256ths of a turn. */
export function sinTurn(t: number): number {
  return SIN[Math.floor(t) & (TURN - 1)]
}

/* exp(-x^2) for x of either sign. */
export function bell(x: number): number {
  const i = Math.abs(x) * GAUSS_STEPS
  return i >= GAUSS_STEPS * GAUSS_END ? 0 : GAUSS[i | 0]
}

export function thr(x: number, y: number): number {
  return BAYER4[(y & 3) * 4 + (x & 3)]
}

export function ease01(from: number, to: number, x: number): number {
  const q = Math.min(1, Math.max(0, (x - from) / (to - from)))
  return q * q * (3 - 2 * q)
}

export function wrap01(x: number): number {
  return x - Math.floor(x)
}

/* The dither is squeezed toward the middle of each step: flat bands with a short dithered seam, not an even grain. */
export function band(ramp: readonly number[], v: number, x: number, y: number, seam = SEAM): number {
  const s = (v < 0 ? 0 : v > 0.9999 ? 0.9999 : v) * (ramp.length - 1)
  const i = s | 0
  return s - i > 0.5 + (BAYER4[(y & 3) * 4 + (x & 3)] - 0.5) * seam ? ramp[i + 1] : ramp[i]
}

/* Sets a pixel and its light; the caller has checked that it lies on the frame. */
export function litAt(fb: Framebuffer, o: number, color: number, light: number): void {
  fb.pixels[o] = color
  fb.emissive[o * 3] = PAL[color * 3] * light
  fb.emissive[o * 3 + 1] = PAL[color * 3 + 1] * light
  fb.emissive[o * 3 + 2] = PAL[color * 3 + 2] * light
}

export function lit(fb: Framebuffer, x: number, y: number, color: number, light: number): void {
  if (x >= 0 && y >= 0 && x < fb.width && y < fb.height) {
    litAt(fb, y * fb.width + x, color, light)
  }
}

export interface Strip {
  cx: number
  cy: number
  ux: number
  uy: number
  from: number
  to: number
  half: number
}

const run = { a: 0, b: 0 }

function clip(lo: number, hi: number, at0: number, slope: number): void {
  if (Math.abs(slope) < 1e-9) {
    if (at0 < lo || at0 > hi) {
      run.b = -Infinity
    }
    return
  }
  const p = (lo - at0) / slope
  const q = (hi - at0) / slope
  run.a = Math.max(run.a, Math.min(p, q))
  run.b = Math.min(run.b, Math.max(p, q))
}

/* Visits every pixel of the frame inside a strip that runs from the centre along (ux, uy): `along` from `from` to `to`, `across` within `half`. Only the pixels of the strip are touched, whatever its angle. */
export function overStrip(fb: Framebuffer, s: Strip, paint: (o: number, x: number, y: number, along: number, across: number) => void): void {
  const ys = [s.from, s.to].flatMap((d) => [s.cy + s.uy * d - Math.abs(s.ux) * s.half, s.cy + s.uy * d + Math.abs(s.ux) * s.half])
  const y0 = Math.max(0, Math.floor(Math.min(...ys)))
  const y1 = Math.min(fb.height - 1, Math.ceil(Math.max(...ys)))
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - s.cy
    run.a = 0.5 - s.cx
    run.b = fb.width - 0.5 - s.cx
    clip(s.from, s.to, dy * s.uy, s.ux)
    clip(-s.half, s.half, dy * s.ux, -s.uy)
    const x0 = Math.max(0, Math.ceil(run.a + s.cx - 0.5))
    const x1 = Math.min(fb.width - 1, Math.floor(run.b + s.cx - 0.5))
    const row = y * fb.width
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - s.cx
      paint(row + x, x, y, dx * s.ux + dy * s.uy, dy * s.ux - dx * s.uy)
    }
  }
}
