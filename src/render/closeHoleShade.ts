import { discFlux, redshift } from './closeHoleOrbit'
import { TEX_N, type HoleTable } from './closeHoleTable'
import type { Framebuffer } from './framebuffer'
import { gasTile, type GasFrame } from './holeGas'
import { tornLight, torn, type TornFrame } from './holeTorn'
import { C } from './palette'
import { BAYER4 } from './dither'
import { CALM_S, FEED_FROM, FIRE, QUIET_RING, TORN_GAS } from './remnant.constants'
import { band, ease01, litAt, TAU } from './remnantPaint'

/* Tone: the disc's bolometric intensity F(r) g^4 is drawn on a log scale, v = (log10 I + shift) / SPAN of the fire ramp, with shift rising with log10 lambda. A thin feed is torn into wisps that stay under the ramp's middle; a strong one is a full disc with lanes. Every number slides from one to the other over FEED_BAND, and the whole disc dithers in over LIGHT_BAND, so no feeding rate is a step. */

const SPAN = 2
const LIGHT_BAND: readonly [number, number] = [-4.2, -3.85]
const FEED_BAND: readonly [number, number] = [-2.25, -1.75]
const WISPY = { shift: 0.6, slope: 0.25, grain: 0.62, lift: 0.15, cap: 0.52, cut: 0.17, soft: 0 }
const FULL = { shift: 1.74, slope: 0.35, grain: 0.3, lift: 0.02, cap: 1, cut: -0.22, soft: 0.22 }
const EMIT_FROM = 0.45
const EMIT_GAIN = 0.5
const RING_R = 8
const RING_LIGHT = 0.2
const QUIET_RING_LIGHT = 0.12
const RING_SMALL_PX: readonly [number, number] = [4, 6]
const TEX_MASK = TEX_N - 1

export interface DiscTone {
  /* Whether anything of the disc shows. */
  on: boolean
  /* How much of it has dithered in. */
  share: number
  /* 0 a wispy thin feed, 1 a full disc. */
  feeding: number
  shift: number
  grain: number
  lift: number
  cap: number
  cut: number
  soft: number
}

export function discTone(lambda: number): DiscTone {
  const m = Math.abs(lambda)
  const lg = m > 0 ? Math.log10(m) : -Infinity
  const share = m > 0 ? ease01(LIGHT_BAND[0], LIGHT_BAND[1], lg) : 0
  if (share === 0) {
    return { on: false, share: 0, feeding: 0, shift: 0, grain: 0, lift: 0, cap: 1, cut: 0, soft: 0 }
  }
  const w = ease01(FEED_BAND[0], FEED_BAND[1], lg)
  const mix = (a: number, b: number): number => a + (b - a) * w
  const thin = WISPY.shift + WISPY.slope * Math.min(0, lg - Math.log10(FEED_FROM))
  const full = FULL.shift + FULL.slope * Math.min(0, lg)
  return { on: true, share, feeding: w, shift: mix(thin, full), grain: mix(WISPY.grain, FULL.grain), lift: mix(WISPY.lift, FULL.lift), cap: mix(WISPY.cap, FULL.cap), cut: mix(WISPY.cut, FULL.cut), soft: mix(WISPY.soft, FULL.soft) }
}

export interface ShadeFrame {
  cx: number
  cy: number
  cos: number
  sin: number
  sense: number
  tone: DiscTone
  gas: GasFrame
  shadowPx: number
  /* Dithers the disc in pixel by pixel. */
  share: number
  /* A torn star's gas takes over this share of the pixels. */
  torn: TornFrame | null
  tornShare: number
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

/* Every screen pixel inside the rotated table rectangle is mapped back to its canonical cell (nearest). Secondary-image cells give way to the photon ring, which stands for every image of order two and up. A hole drawn at shadowPx samples a table built for a larger size t.size: the map is scaled by t.size / shadowPx, so the disc keeps the proportions of the hole whatever rung it came from. */
export function shadeDisc(fb: Framebuffer, t: HoleTable, f: ShadeFrame): void {
  const share = f.share * f.tone.share
  if (t.w === 0 || share <= 0) {
    return
  }
  const W = fb.width
  const H = fb.height
  const { gas, tone, sense, torn: arm } = f
  const { turnA, turnB, weightA, weightB, add, spotRow, spotAngle, spotAt } = gas
  const tile = gasTile()
  const k = t.size / f.shadowPx
  const c = f.cos * k
  const s = f.sin * k
  const logs = sense > 0 ? t.logP : t.logM
  const ringIn = (f.shadowPx - 0.5) * (f.shadowPx - 0.5)
  const ringOut = (f.shadowPx + 0.5) * (f.shadowPx + 0.5)
  const { cap, shift, cut, soft } = tone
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
    const erow = ((y + 2) & 3) * 4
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
      const q = BAYER4[brow + (x & 3)]
      if (share <= q) {
        continue
      }
      if (t.order[cell] > 0) {
        const rr = dx * dx + dy * dy
        if (rr >= ringIn && rr <= ringOut) {
          continue
        }
      }
      const a = t.ann[cell]
      const z = t.azi[cell]
      const at = a * TEX_N
      const g = tile[at + ((z - turnA[a]) & TEX_MASK)] * weightA + tile[at + ((z - turnB[a]) & TEX_MASK)] * weightB
      const base = (logs[cell] + shift) / SPAN
      const edge = BAYER4[erow + ((x + 1) & 3)]
      let light: number
      let color: number
      if (arm !== null && f.tornShare > edge) {
        const b = tornLight(arm, a, z * sense)
        if (b < 0) {
          continue
        }
        light = torn.armLit ? base * 0.28 + b * 0.78 + g : base * 0.5 + b * 0.72 + g * 0.8
        if (cov < 1 && cov <= edge) {
          continue
        }
        color = band(torn.armLit ? TORN_GAS : FIRE, light, x, y)
      } else {
        light = base + g + add[a] + spotRow[a] * spotAngle[(z - spotAt) & TEX_MASK]
        if (light < cut + soft * q || (cov < 1 && cov <= edge)) {
          continue
        }
        color = band(FIRE, light > cap ? cap : light, x, y)
        light = light > cap ? cap : light
      }
      litAt(fb, row + x, color, light > EMIT_FROM ? EMIT_GAIN * (light - EMIT_FROM) : 0)
    }
  }
}

export interface CoreFrame {
  cx: number
  cy: number
  cos: number
  sin: number
  sense: number
  sinI: number
  /* M per pixel is 1 / scale. */
  scale: number
  tone: DiscTone
  time: number
}

/* The shadow (every pixel whose centre lies inside b_crit by more than half a pixel) and a one-pixel photon ring on its edge: starlight with a slow swell going round it while the hole is quiet, the disc's own light (r = RING_R) with its Doppler tilt while it feeds. */
export function drawCore(fb: Framebuffer, size: number, f: CoreFrame): void {
  const W = fb.width
  const reach = size + 1
  const inner = (size - 0.5) * (size - 0.5)
  const outer = (size + 0.5) * (size + 0.5)
  const omega = Math.pow(RING_R, -1.5) * f.sinI
  const flux = Math.log10(discFlux(RING_R))
  const swell = (f.time / CALM_S) * TAU
  const whole = ease01(RING_SMALL_PX[0], RING_SMALL_PX[1], size)
  for (let y = Math.max(0, Math.ceil(f.cy - reach)); y < Math.min(fb.height, f.cy + reach); y++) {
    const dy = y + 0.5 - f.cy
    for (let x = Math.max(0, Math.ceil(f.cx - reach)); x < Math.min(W, f.cx + reach); x++) {
      const dx = x + 0.5 - f.cx
      const rr = dx * dx + dy * dy
      if (rr > outer) {
        continue
      }
      const o = y * W + x
      if (rr < inner) {
        litAt(fb, o, C.void, 0)
        continue
      }
      if (f.tone.share > BAYER4[((y + 1) & 3) * 4 + ((x + 2) & 3)]) {
        const g = redshift(RING_R, (omega * (dx * f.cos + dy * f.sin)) / f.scale, f.sense)
        const v = (flux + 4 * Math.log10(g) + f.tone.shift) / SPAN
        litAt(fb, o, band(FIRE, Math.max(0.5, v + 0.12), x, y), RING_LIGHT)
        continue
      }
      const w = 0.5 + 0.5 * Math.cos(Math.atan2(dy, dx) - swell)
      const color = whole > BAYER4[(y & 3) * 4 + (x & 3)] ? band(QUIET_RING, 0.25 + 0.6 * w, x, y) : w > 0.55 ? C.starPale : C.starYellow
      litAt(fb, o, color, QUIET_RING_LIGHT)
    }
  }
}
