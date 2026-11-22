import { bayer, rampIndex } from './dither'
import type { Framebuffer } from './framebuffer'
import { C, PALETTE_RGB } from './palette'

/* Two narrow, optically thin beams along the spin axis, in M: from JET.z0 (front) or the shadow edge (back) out to
   JET.zMax, half-width w0 + slope z. Seen from 80 degrees the +axis beam leans toward the viewer and lies in front of
   everything; the -axis beam lies behind the hole and behind the disc's direct image, but in front of its lensed
   secondary image. Relativistic beaming at speed JET.speed sets their ratio. */

export const JET = { z0: 3, zMax: 60, w0: 0.3, slope: 0.014, speed: 0.9, spectral: 0.6 }
export const JET_RAMP = [C.indigo, C.teal, C.cyan, C.ice] as const
export const JET_GAIN = 0.6
export const JET_COLOR_GAIN = 0.75
export const JET_PRESENCE = 3
const JET_EMIT = 0.12
const PAL = Float32Array.from(PALETTE_RGB, (v) => v / 255)

export function jetEmissivity(z: number): number {
  return 1 / (1 + z / 12)
}

export function jetBeaming(inclination: number): { front: number; back: number } {
  const c = JET.speed * Math.cos(inclination)
  const p = 2 + JET.spectral
  return { front: 1, back: Math.pow((1 - c) / (1 + c), p) }
}

export interface JetFrame {
  cx: number
  cy: number
  ux: number
  uy: number
  scale: number
  sinI: number
  shadowPx: number
  strength: number
  boost: number
}

export interface JetMask {
  bits: Uint8Array
  list: Int32Array
  count: number
}

export function jetMaskFor(mask: JetMask | null, size: number): JetMask {
  if (mask !== null && mask.bits.length === size) {
    return mask
  }
  return { bits: new Uint8Array(size), list: new Int32Array(4096), count: 0 }
}

export function clearJetMask(mask: JetMask): void {
  for (let k = 0; k < mask.count; k++) {
    mask.bits[mask.list[k]] = 0
  }
  mask.count = 0
}

function mark(mask: JetMask, o: number): void {
  if (mask.bits[o] === 1) {
    return
  }
  mask.bits[o] = 1
  if (mask.count === mask.list.length) {
    const grown = new Int32Array(mask.list.length * 2)
    grown.set(mask.list)
    mask.list = grown
  }
  mask.list[mask.count++] = o
}

export function drawJet(fb: Framebuffer, f: JetFrame, front: boolean, mask: JetMask | null): void {
  const sign = front ? 1 : -1
  const ax = sign * f.ux
  const ay = sign * f.uy
  const pxPerZ = f.scale * f.sinI
  const start = front ? JET.z0 * pxPerZ : f.shadowPx + 1
  const end = JET.zMax * pxPerZ
  const wMax = (JET.w0 + JET.slope * JET.zMax) * f.scale + 1
  const level = f.strength * f.boost * (2 / f.sinI) * JET_GAIN
  const W = fb.width
  const H = fb.height
  const xs = [f.cx + ax * start - ay * wMax, f.cx + ax * start + ay * wMax, f.cx + ax * end - ay * wMax, f.cx + ax * end + ay * wMax]
  const ys = [f.cy + ay * start + ax * wMax, f.cy + ay * start - ax * wMax, f.cy + ay * end + ax * wMax, f.cy + ay * end - ax * wMax]
  const y0 = Math.max(0, Math.floor(Math.min(...ys)))
  const y1 = Math.min(H - 1, Math.ceil(Math.max(...ys)))
  const x0 = Math.max(0, Math.floor(Math.min(...xs)))
  const x1 = Math.min(W - 1, Math.ceil(Math.max(...xs)))
  const rr = (f.shadowPx + 0.5) * (f.shadowPx + 0.5)
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - f.cy
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - f.cx
      const along = dx * ax + dy * ay
      if (along < start || along > end) {
        continue
      }
      if (!front && dx * dx + dy * dy < rr) {
        continue
      }
      const z = along / pxPerZ
      const w = (JET.w0 + JET.slope * z) * f.scale
      const across = Math.abs(dx * ay - dy * ax)
      if (across > w + 0.5) {
        continue
      }
      const q = Math.min(1, across / (w + 0.5))
      const v = level * Math.sqrt(1 - q * q) * jetEmissivity(z)
      if (JET_PRESENCE * v <= bayer(x, y)) {
        continue
      }
      const o = y * W + x
      const color = rampIndex(JET_RAMP, v * JET_COLOR_GAIN, x, y)
      fb.pixels[o] = color
      const e = JET_EMIT * Math.min(1, v)
      fb.emissive[o * 3] = PAL[C.cyan * 3] * e
      fb.emissive[o * 3 + 1] = PAL[C.cyan * 3 + 1] * e
      fb.emissive[o * 3 + 2] = PAL[C.cyan * 3 + 2] * e
      if (mask !== null) {
        mark(mask, o)
      }
    }
  }
}
