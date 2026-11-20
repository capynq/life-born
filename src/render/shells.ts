import { hash32 } from '../sim/rng'
import { clamp01, smoothstep } from './bangFx'
import type { CloudLayer } from './cloudLayer'
import { CLOUD_FACTOR } from './cloudLayer'
import { bayer, rampIndex } from './dither'
import type { Framebuffer } from './framebuffer'
import { emitDisc } from './raster'

export type RGB = readonly [number, number, number]

export const SEDOV_EXPONENT = 0.4
export const REMNANT_START_WORLD = 0.6
export const REMNANT_MAX_WORLD = 10
export const PLANETARY_START_WORLD = 2
export const PLANETARY_SPEED_WORLD = 0.5
export const NOVA_MAX_WORLD = 3
export const SHELL_FADE_PX = 3
export const INTERIOR_CAP_PX = 48

const TAU = Math.PI * 2
const UINT32 = 4294967296
const HALF_WIDTH_FRACTION = 0.08
const HALF_WIDTH_MIN_PX = 0.7
const HALF_WIDTH_MAX_PX = 3
const WOBBLE_DEPTH = 0.05
const WOBBLE_CYCLES = 3
const WOBBLE_SALT = 0x91e7
const ARC_CYCLES = 9
const ARC_SALT = 0x3a5c
const ARC_FLOOR = 0.06
const INTERIOR_GAIN = 0.08
const INTERIOR_LIMB = 4
const FILAMENT_MIN_PX = 8
const FILAMENT_STEP_PX = 12
const FILAMENT_MAX = 5
const FILAMENT_WIDTH_PX = 0.5
const FILAMENT_RADIUS_LO = 0.85
const FILAMENT_RADIUS_SPAN = 0.17
const FILAMENT_ARC_MIN = 0.25
const FILAMENT_ARC_SPAN = 0.25
const FILAMENT_WISP_CYCLES = 14
const FILAMENT_STRIDE = 4
const FILAMENT_GAIN = 0.7
const DOT_FADE_START_PX = 0.5

export interface ShellStyle {
  rim: readonly number[]
  interior: number
  filament: number
  emit: number
}

export interface CloudShellLook {
  rim: RGB
  interior: RGB | null
  filament: RGB | null
}

interface Shade {
  rim: number
  core: number
  fil: number
}

interface Geometry {
  rPx: number
  halfWidth: number
  outer: number
  inner: number
  arcs: number[]
  seed: number
}

const scratch: Shade = { rim: 0, core: 0, fil: 0 }

export function sedovRadius(age: number, duration: number, maxWorld: number): number {
  const p = duration > 0 ? clamp01(age / duration) : 1
  return REMNANT_START_WORLD + (maxWorld - REMNANT_START_WORLD) * Math.pow(p, SEDOV_EXPONENT)
}

export function planetaryRadius(age: number): number {
  return PLANETARY_START_WORLD + PLANETARY_SPEED_WORLD * Math.max(0, age)
}

export function novaRadius(p: number, maxWorld: number): number {
  const q = clamp01(p)
  return maxWorld * (1 - (1 - q) * (1 - q))
}

export function shellLod(px: number): { ring: boolean; dot: number } {
  if (px >= SHELL_FADE_PX) {
    return { ring: true, dot: 0 }
  }
  return { ring: false, dot: smoothstep(DOT_FADE_START_PX, SHELL_FADE_PX, px) }
}

export function shellSeed(id: number, time: number): number {
  return hash32(id, Math.round(time * 1000))
}

export function annulusSpans(dy: number, inner: number, outer: number): number[] {
  const out: number[] = []
  const dy2 = dy * dy
  if (dy2 >= outer * outer) {
    return out
  }
  const xo = Math.sqrt(outer * outer - dy2)
  if (dy2 >= inner * inner) {
    out.push(-xo, xo)
    return out
  }
  const xi = Math.sqrt(inner * inner - dy2)
  out.push(-xo, -xi, xi, xo)
  return out
}

function cellNoise(i: number, seed: number, cycles: number): number {
  const m = ((i % cycles) + cycles) % cycles
  return hash32(m, seed) / UINT32
}

export function clumpNoise(theta: number, seed: number, cycles: number): number {
  const u = (theta / TAU + 1) * cycles
  const i = Math.floor(u)
  const f = u - i
  const s = f * f * (3 - 2 * f)
  const a = cellNoise(i, seed, cycles)
  const b = cellNoise(i + 1, seed, cycles)
  return a + (b - a) * s
}

export function filamentArcs(seed: number, rPx: number): number[] {
  const count = rPx < FILAMENT_MIN_PX ? 0 : Math.min(FILAMENT_MAX, 1 + Math.floor((rPx - FILAMENT_MIN_PX) / FILAMENT_STEP_PX))
  const out: number[] = []
  for (let k = 0; k < count; k++) {
    out.push(
      (TAU * hash32(2 * k + 1, seed)) / UINT32 - Math.PI,
      FILAMENT_ARC_MIN + (FILAMENT_ARC_SPAN * hash32(2 * k + 2, seed)) / UINT32,
      FILAMENT_RADIUS_LO + (FILAMENT_RADIUS_SPAN * hash32(k + 101, seed)) / UINT32,
      hash32(k + 201, seed),
    )
  }
  return out
}

function geometry(rPx: number, seed: number): Geometry {
  const halfWidth = Math.min(HALF_WIDTH_MAX_PX, Math.max(HALF_WIDTH_MIN_PX, rPx * HALF_WIDTH_FRACTION))
  const interior = rPx <= INTERIOR_CAP_PX
  return {
    rPx,
    halfWidth,
    outer: rPx * (1 + WOBBLE_DEPTH) + halfWidth,
    inner: interior ? 0 : Math.max(0, rPx * (1 - WOBBLE_DEPTH) - halfWidth),
    arcs: filamentArcs(seed, rPx),
    seed,
  }
}

function shadeAt(dx: number, dy: number, g: Geometry, core: boolean): Shade {
  const d = Math.sqrt(dx * dx + dy * dy)
  const theta = Math.atan2(dy, dx)
  const wobble = 1 + WOBBLE_DEPTH * (2 * clumpNoise(theta, g.seed ^ WOBBLE_SALT, WOBBLE_CYCLES) - 1)
  const reff = g.rPx * wobble
  const rq = (d - reff) / g.halfWidth
  const arc = clumpNoise(theta, g.seed ^ ARC_SALT, ARC_CYCLES)
  const bright = ARC_FLOOR + (1 - ARC_FLOOR) * smoothstep(0.4, 0.7, arc)
  scratch.rim = Math.exp(-rq * rq) * bright
  scratch.core = core && d < reff ? INTERIOR_GAIN * Math.pow(d / reff, INTERIOR_LIMB) : 0
  let fil = 0
  const arcs = g.arcs
  for (let i = 0; i < arcs.length; i += FILAMENT_STRIDE) {
    let dt = theta - arcs[i]
    dt -= TAU * Math.round(dt / TAU)
    const t = dt / arcs[i + 1]
    if (t * t >= 1) {
      continue
    }
    const q = (d - g.rPx * arcs[i + 2]) / FILAMENT_WIDTH_PX
    const wisp = smoothstep(0.12, 0.45, clumpNoise(theta, arcs[i + 3], FILAMENT_WISP_CYCLES))
    fil += (1 - t * t) * Math.exp(-q * q) * wisp
  }
  scratch.fil = fil > 1 ? 1 : fil
  return scratch
}

export function drawShellPixels(fb: Framebuffer, sx: number, sy: number, rPx: number, lift: number, tone: number, style: ShellStyle, seed: number): void {
  const cx = Math.round(sx)
  const cy = Math.round(sy)
  const g = geometry(rPx, seed)
  const hasInterior = rPx <= INTERIOR_CAP_PX && style.interior >= 0
  const hasFilament = style.filament >= 0
  const reach = Math.ceil(g.outer)
  const y0 = Math.max(0, cy - reach)
  const y1 = Math.min(fb.height - 1, cy + reach)
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy
    const spans = annulusSpans(dy, g.inner, g.outer)
    for (let s = 0; s < spans.length; s += 2) {
      const x0 = Math.max(0, cx + Math.ceil(spans[s]))
      const x1 = Math.min(fb.width - 1, cx + Math.floor(spans[s + 1]))
      for (let x = x0; x <= x1; x++) {
        const sh = shadeAt(x - cx, dy, g, hasInterior)
        const total = lift * Math.min(1, sh.rim + sh.core + FILAMENT_GAIN * sh.fil)
        if (total <= bayer(x, y)) {
          continue
        }
        let index: number
        if (hasFilament && sh.fil > sh.rim * 0.6 && sh.fil > sh.core) {
          index = style.filament
        } else if (hasInterior && sh.core > sh.rim) {
          index = style.interior
        } else {
          index = rampIndex(style.rim, tone, x, y)
        }
        fb.set(x, y, index)
        fb.emit(x, y, index, style.emit * total)
      }
    }
  }
}

export function drawShellAt(fb: Framebuffer, sx: number, sy: number, rPx: number, lift: number, tone: number, style: ShellStyle, seed: number): void {
  if (lift <= 0 || rPx <= 0) {
    return
  }
  const lod = shellLod(rPx)
  if (!lod.ring) {
    if (lod.dot > 0) {
      emitDisc(fb, Math.round(sx), Math.round(sy), 1, style.rim[style.rim.length - 1], style.emit * lod.dot * lift)
    }
    return
  }
  drawShellPixels(fb, sx, sy, rPx, lift, tone, style, seed)
}

export function depositShellAt(clouds: CloudLayer, sx: number, sy: number, rPx: number, amount: number, look: CloudShellLook, seed: number): void {
  if (amount <= 0 || rPx <= 0) {
    return
  }
  const lod = shellLod(rPx)
  if (!lod.ring) {
    if (lod.dot > 0) {
      clouds.depositGlow(Math.floor(sx / CLOUD_FACTOR), Math.floor(sy / CLOUD_FACTOR), look.rim[0], look.rim[1], look.rim[2], amount * lod.dot)
    }
    return
  }
  const F = CLOUD_FACTOR
  const g = geometry(rPx, seed)
  const hasInterior = rPx <= INTERIOR_CAP_PX && look.interior !== null
  const k0 = Math.max(0, Math.floor((sy - g.outer - F / 2) / F))
  const k1 = Math.min(clouds.height - 1, Math.ceil((sy + g.outer - F / 2) / F))
  for (let k = k0; k <= k1; k++) {
    const dy = k * F + F / 2 - sy
    const spans = annulusSpans(dy, g.inner, g.outer)
    for (let s = 0; s < spans.length; s += 2) {
      const c0 = Math.max(0, Math.ceil((sx + spans[s] - F / 2) / F))
      const c1 = Math.min(clouds.width - 1, Math.floor((sx + spans[s + 1] - F / 2) / F))
      for (let c = c0; c <= c1; c++) {
        const sh = shadeAt(c * F + F / 2 - sx, dy, g, hasInterior)
        if (sh.rim > 0) {
          clouds.depositGlow(c, k, look.rim[0], look.rim[1], look.rim[2], amount * sh.rim)
        }
        if (hasInterior && sh.core > 0 && look.interior !== null) {
          clouds.depositGlow(c, k, look.interior[0], look.interior[1], look.interior[2], amount * sh.core)
        }
        if (sh.fil > 0 && look.filament !== null) {
          clouds.depositGlow(c, k, look.filament[0], look.filament[1], look.filament[2], amount * sh.fil)
        }
      }
    }
  }
}
