import { R_ISCO, discFlux, redshift } from './closeHoleOrbit'
import { annulusRadius, N_ANN, TEX_N, type HoleTable } from './closeHoleTable'
import type { JetMask } from './closeHoleJet'
import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { C, PALETTE_RGB } from './palette'
import { hash32 } from '../sim/rng'

/* Tone: the disc's bolometric intensity F(r) g^4 is drawn on a log scale, t = (log10 I + shift) / SPAN, with shift
   rising with log10 lambda; t below 0 fades into the background by dither instead of a hard cut. The display clock is
   the star close-up's 2 s floor: the ISCO turns once per ISCO_TURN_S and each radius follows Kepler, P ~ r^1.5. */

export const HOT_RAMP = [C.maroon, C.rust, C.ember, C.peach, C.starYellow, C.starPale, C.white] as const
export const RING_QUIET = C.maroon
export const RING_QUIET_DENSITY = 0.22
const RING_FILL_BAND: readonly [number, number] = [1.5, 16]
export const ISCO_TURN_S = 2
export const TONE = { span: 2, fade: 0.35, base: 1.74, slope: 0.35, thinFrom: 0.01, flowFrom: 1e-4, flowBase: 0.6, flowSlope: 0.25, flowCap: 2 }
const TEX_AMP = 0.07
const TEX_MASK = TEX_N - 1
const EMIT_FROM = 0.35
const EMIT_GAIN = 0.55
const RING_EMIT_R = 8
const RING_QUIET_EMIT = 0.05
const RING_WARM_STEPS = 2
const RING_SMALL_EMIT = 0.12
const PAL = Float32Array.from(PALETTE_RGB, (v) => v / 255)

export interface DiscTone {
  on: boolean
  shift: number
  cap: number
}

export function discTone(lambda: number): DiscTone {
  const m = Math.abs(lambda)
  if (!(m >= TONE.flowFrom)) {
    return { on: false, shift: 0, cap: HOT_RAMP.length - 1 }
  }
  if (m < TONE.thinFrom) {
    return { on: true, shift: TONE.flowBase + TONE.flowSlope * Math.log10(m / TONE.thinFrom), cap: TONE.flowCap }
  }
  return { on: true, shift: TONE.base + TONE.slope * Math.log10(Math.min(m, 1)), cap: HOT_RAMP.length - 1 }
}

export function toneT(logI: number, tone: DiscTone): number {
  return (logI + tone.shift) / TONE.span
}

let tex: Float32Array | null = null

export function discTexture(): Float32Array {
  if (tex !== null) {
    return tex
  }
  tex = new Float32Array(N_ANN * TEX_N)
  for (let a = 0; a < N_ANN; a++) {
    let peak = 0
    const row = a * TEX_N
    for (let h = 0; h < 3; h++) {
      const m = 2 + (hash32(0x40e, a * 7 + h) % 9)
      const phase = (hash32(0x51f, a * 7 + h) / 4294967296) * 2 * Math.PI
      const amp = 1 / (h + 1)
      for (let k = 0; k < TEX_N; k++) {
        tex[row + k] += amp * Math.sin((2 * Math.PI * m * k) / TEX_N + phase)
      }
    }
    for (let k = 0; k < TEX_N; k++) {
      peak = Math.max(peak, Math.abs(tex[row + k]))
    }
    for (let k = 0; k < TEX_N; k++) {
      tex[row + k] *= TEX_AMP / peak
    }
  }
  return tex
}

export function annulusTurns(time: number, sense: number, out: Int32Array): void {
  for (let a = 0; a < N_ANN; a++) {
    const period = ISCO_TURN_S * Math.pow(annulusRadius(a) / R_ISCO, 1.5)
    const turns = (sense * time) / period
    out[a] = Math.floor((turns - Math.floor(turns)) * TEX_N)
  }
}

export interface ShadeFrame {
  cx: number
  cy: number
  cos: number
  sin: number
  sense: number
  tone: DiscTone
  rot: Int32Array
  mask: JetMask | null
  shadowPx?: number
  share?: number
}

function rampPick(t: number, cap: number, thr: number): number {
  const s = t * (HOT_RAMP.length - 1)
  if (s >= cap) {
    return HOT_RAMP[cap]
  }
  const i = Math.floor(s)
  return s - i > thr ? HOT_RAMP[i + 1] : HOT_RAMP[i]
}

function setEmit(fb: Framebuffer, o: number, color: number, e: number): void {
  fb.emissive[o * 3] = PAL[color * 3] * e
  fb.emissive[o * 3 + 1] = PAL[color * 3 + 1] * e
  fb.emissive[o * 3 + 2] = PAL[color * 3 + 2] * e
}

function spanOf(lo: number, hi: number, k0: number, slope: number, out: { a: number; b: number }): void {
  if (Math.abs(slope) < 1e-12) {
    if (k0 < lo || k0 >= hi) {
      out.a = 1
      out.b = 0
    }
    return
  }
  let p = (lo - k0) / slope
  let q = (hi - k0) / slope
  if (p > q) {
    const s = p
    p = q
    q = s
  }
  out.a = Math.max(out.a, p)
  out.b = Math.min(out.b, q)
}

const span = { a: 0, b: 0 }

/* Every screen pixel inside the rotated table rectangle is mapped back to its canonical cell (nearest). Secondary-image
   cells give way to the back jet and to the photon ring, which stands for every image of order two and up. A hole drawn
   at shadowPx samples a table built for a larger size t.size: the map is scaled by t.size / shadowPx, so the disc keeps
   the proportions of the hole whatever rung it came from. share (default 1) dithers the disc in pixel by pixel. */
export function shadeDisc(fb: Framebuffer, t: HoleTable, f: ShadeFrame): void {
  if (t.w === 0) {
    return
  }
  const W = fb.width
  const H = fb.height
  const shadow = f.shadowPx ?? t.size
  const k = t.size / shadow
  const share = f.share ?? 1
  const c = f.cos * k
  const s = f.sin * k
  const texture = discTexture()
  const logs = f.sense > 0 ? t.logP : t.logM
  const ringIn = (shadow - 0.5) * (shadow - 0.5)
  const ringOut = (shadow + 0.5) * (shadow + 0.5)
  const bits = f.mask === null ? null : f.mask.bits
  const cap = f.tone.cap
  const shift = f.tone.shift
  const inv = 1 / TONE.span
  const reach = Math.hypot(Math.max(-t.x0, t.x0 + t.w), Math.max(-t.y0, t.y0 + t.h)) / k + 1
  const yA = Math.max(0, Math.floor(f.cy - reach))
  const yB = Math.min(H - 1, Math.ceil(f.cy + reach))
  for (let y = yA; y <= yB; y++) {
    const dy = y + 0.5 - f.cy
    span.a = -Infinity
    span.b = Infinity
    spanOf(t.x0, t.x0 + t.w, dy * s, c, span)
    spanOf(t.y0, t.y0 + t.h, dy * c, -s, span)
    const xA = Math.max(0, Math.ceil(f.cx + span.a - 0.5) - 1)
    const xB = Math.min(W - 1, Math.floor(f.cx + span.b - 0.5) + 1)
    if (xB < xA) {
      continue
    }
    let dx = xA + 0.5 - f.cx
    let u = dx * c + dy * s
    let v = -dx * s + dy * c
    const row = y * W
    const brow = (y & 3) * 4
    for (let x = xA; x <= xB; x++, dx += 1, u += c, v -= s) {
      const i = Math.floor(u) - t.x0
      const j = Math.floor(v) - t.y0
      if (i < 0 || j < 0 || i >= t.w || j >= t.h) {
        continue
      }
      const cell = j * t.w + i
      const cov = t.cover[cell]
      if (cov === 0) {
        continue
      }
      const thr = BAYER4[brow + (x & 3)]
      if (share < 1 && share <= thr) {
        continue
      }
      const o = row + x
      if (t.order[cell] > 0) {
        const rr = dx * dx + dy * dy
        if ((rr >= ringIn && rr <= ringOut) || (bits !== null && bits[o] === 1)) {
          continue
        }
      }
      const a = t.ann[cell]
      const tt = (logs[cell] + texture[a * TEX_N + ((t.azi[cell] - f.rot[a]) & TEX_MASK)] + shift) * inv
      let color: number
      if (tt < 0) {
        if (cov * (1 + tt / TONE.fade) <= thr) {
          continue
        }
        color = HOT_RAMP[0]
      } else {
        if (cov < 1 && cov <= BAYER4[((y + 2) & 3) * 4 + ((x + 1) & 3)]) {
          continue
        }
        color = rampPick(tt, cap, thr)
      }
      fb.pixels[o] = color
      setEmit(fb, o, color, tt > EMIT_FROM ? EMIT_GAIN * (tt - EMIT_FROM) : 0)
    }
  }
}

/* A quiet hole's photon ring is a sparse dither at its full size and fills in as the hole shrinks, so a hole of a pixel or two is still a visible rim. */
export function smallness(size: number): number {
  return 1 - Math.min(1, Math.max(0, (size - RING_FILL_BAND[0]) / (RING_FILL_BAND[1] - RING_FILL_BAND[0])))
}

/* The quiet ring warms from maroon toward ember as the hole shrinks, by dither. */
function quietColour(small: number, thr: number): number {
  const s = small * RING_WARM_STEPS
  const i = Math.min(RING_WARM_STEPS, Math.floor(s))
  return HOT_RAMP[s - i > thr && i < RING_WARM_STEPS ? i + 1 : i]
}

export function quietDensity(size: number): number {
  const small = smallness(size)
  return RING_QUIET_DENSITY + (1 - RING_QUIET_DENSITY) * small * small
}

export interface CoreFrame {
  cx: number
  cy: number
  cos: number
  sin: number
  sense: number
  scale: number
  sinI: number
  tone: DiscTone
  density?: number
}

/* The shadow (every pixel whose centre lies inside b_crit by more than half a pixel) and a one-pixel photon ring on the
   edge; when the disc is lit, the ring carries the disc's light (r = RING_EMIT_R) with its Doppler tilt. */
export function drawCore(fb: Framebuffer, size: number, f: CoreFrame): void {
  const W = fb.width
  const H = fb.height
  const reach = size + 1
  const inner = (size - 0.5) * (size - 0.5)
  const outer = (size + 0.5) * (size + 0.5)
  const omega = Math.pow(RING_EMIT_R, -1.5) * f.sinI
  const flux = discFlux(RING_EMIT_R)
  const density = f.density ?? quietDensity(size)
  const small = smallness(size)
  for (let y = Math.max(0, Math.ceil(f.cy - reach)); y < Math.min(H, f.cy + reach); y++) {
    const dy = y + 0.5 - f.cy
    for (let x = Math.max(0, Math.ceil(f.cx - reach)); x < Math.min(W, f.cx + reach); x++) {
      const dx = x + 0.5 - f.cx
      const rr = dx * dx + dy * dy
      if (rr > outer) {
        continue
      }
      const o = y * W + x
      if (rr < inner) {
        fb.pixels[o] = C.void
        setEmit(fb, o, C.void, 0)
        continue
      }
      let color: number = quietColour(small, BAYER4[((y + 1) & 3) * 4 + ((x + 2) & 3)])
      let e = RING_QUIET_EMIT + RING_SMALL_EMIT * small
      let drawn = BAYER4[(y & 3) * 4 + (x & 3)] < density
      if (f.tone.on) {
        const a = (dx * f.cos + dy * f.sin) / f.scale
        const g = redshift(RING_EMIT_R, omega * a, f.sense)
        const tt = toneT(Math.log10(flux * g * g * g * g), f.tone)
        if (tt > 0.3) {
          color = rampPick(tt, f.tone.cap, BAYER4[(y & 3) * 4 + (x & 3)])
          e = tt > EMIT_FROM ? EMIT_GAIN * (tt - EMIT_FROM) : RING_QUIET_EMIT
          drawn = true
        }
      }
      if (!drawn) {
        continue
      }
      fb.pixels[o] = color
      setEmit(fb, o, color, e)
    }
  }
}
