import { hash32 } from '../sim/rng'
import { smoothstep } from './bangFx'
import { bayer, rampIndex } from './dither'
import type { Camera } from './camera'
import { CLOUD_FACTOR, CLOUD_SHIFT, type CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { PALETTE_RGB, RAMP } from './palette'
import { NEBULA_NEAR, NEBULA_NEAR_RISE_S } from './effects.constants'
import type { Effect } from './effectsSpawn'

const NURSERY_PX = 14

const NURSERY_GAIN = 0.9

const NURSERY_RGB: readonly [number, number, number] = [1, 0.45, 0.72]

const NEBULA_EMIT = 0.05

const NEBULA_THRESHOLD = 0.9

const NEBULA_THIN_SALT = 0x6e6562

const NEBULA_MIN_KEEP = 0.15

const UINT32_RANGE = 4294967296

const NEBULA_OCTAVES: readonly { cell: number; weight: number }[] = [
  { cell: 24, weight: 0.6 },
  { cell: 9, weight: 0.4 },
]

const LATTICE_MUL = 0x27d4eb2d

const UINT32_SCALE = 1 / 4294967296

export function drawNebulaCloud(
  fb: Framebuffer,
  clouds: CloudLayer,
  cam: Camera,
  e: Extract<Effect, { kind: 'nebula' }>,
  fade: number,
  sx: number,
  sy: number,
  keep: number,
): void {
  const radius = e.radius * cam.zoom
  if (radius <= 0 || fade <= 0) {
    return
  }
  const thin = Math.min(keep, nebulaHazeKeep(radius, fb.width, fb.height))
  const ramp = RAMP[e.ramp]
  const reach = Math.ceil(radius)
  const cx0 = Math.max(0, sx - reach) >> CLOUD_SHIFT
  const cx1 = Math.min(fb.width - 1, sx + reach) >> CLOUD_SHIFT
  const cy0 = Math.max(0, sy - reach) >> CLOUD_SHIFT
  const cy1 = Math.min(fb.height - 1, sy + reach) >> CLOUD_SHIFT
  for (let cy = cy0; cy <= cy1; cy++) {
    const py = cy * CLOUD_FACTOR + CLOUD_FACTOR / 2
    const dy = py - sy
    for (let cx = cx0; cx <= cx1; cx++) {
      const px = cx * CLOUD_FACTOR + CLOUD_FACTOR / 2
      const dx = px - sx
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d >= radius || (thin < 1 && hash32(e.seed ^ NEBULA_THIN_SALT, cy * clouds.width + cx) / UINT32_RANGE >= thin)) {
        continue
      }
      const falloff = 1 - d / radius
      const density = falloff * falloff * fade * cloudNoise(px, py, e.seed)
      if (density <= 0) {
        continue
      }
      const index = ramp[Math.min(ramp.length - 1, Math.floor(density * ramp.length))]
      const p = index * 3
      clouds.depositGlow(cx, cy, PALETTE_RGB[p] / 255, PALETTE_RGB[p + 1] / 255, PALETTE_RGB[p + 2] / 255, density)
      fb.emit(px, py, index, NEBULA_EMIT * density)
    }
  }
}

function forEachCell(clouds: CloudLayer, sx: number, sy: number, reach: number, visit: (cx: number, cy: number, dx: number, dy: number) => void): void {
  const cx0 = Math.max(0, sx - reach) >> CLOUD_SHIFT
  const cx1 = Math.min(clouds.width * CLOUD_FACTOR - 1, sx + reach) >> CLOUD_SHIFT
  const cy0 = Math.max(0, sy - reach) >> CLOUD_SHIFT
  const cy1 = Math.min(clouds.height * CLOUD_FACTOR - 1, sy + reach) >> CLOUD_SHIFT
  for (let cy = cy0; cy <= cy1; cy++) {
    const dy = cy * CLOUD_FACTOR + CLOUD_FACTOR / 2 - sy
    for (let cx = cx0; cx <= cx1; cx++) {
      visit(cx, cy, cx * CLOUD_FACTOR + CLOUD_FACTOR / 2 - sx, dy)
    }
  }
}

export function drawNursery(clouds: CloudLayer, env: number, sx: number, sy: number): void {
  const sigma = NURSERY_PX / 2
  forEachCell(clouds, sx, sy, NURSERY_PX, (cx, cy, dx, dy) => {
    const r2 = (dx * dx + dy * dy) / (sigma * sigma)
    if (r2 > 9) {
      return
    }
    clouds.depositGlow(cx, cy, NURSERY_RGB[0], NURSERY_RGB[1], NURSERY_RGB[2], Math.exp(-r2 / 2) * env * NURSERY_GAIN)
  })
}

function lattice(ix: number, iy: number, seed: number): number {
  return hash32(Math.imul(ix, LATTICE_MUL) ^ iy, seed) * UINT32_SCALE
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const a = lattice(ix, iy, seed)
  const b = lattice(ix + 1, iy, seed)
  const c = lattice(ix, iy + 1, seed)
  const d = lattice(ix + 1, iy + 1, seed)
  const top = a + (b - a) * sx
  const bottom = c + (d - c) * sx
  return top + (bottom - top) * sy
}

function cloudNoise(px: number, py: number, seed: number): number {
  let sum = 0
  for (let o = 0; o < NEBULA_OCTAVES.length; o++) {
    const { cell, weight } = NEBULA_OCTAVES[o]
    sum += weight * valueNoise(px / cell, py / cell, seed + o)
  }
  return sum
}

/* Once the cloud's screen radius passes the view half-diagonal, dot density falls as H / R, floored so the haze never vanishes. */

function nebulaHazeKeep(radius: number, width: number, height: number): number {
  const halfDiagonal = Math.hypot(width, height) / 2
  return Math.max(NEBULA_MIN_KEEP, Math.min(1, halfDiagonal / radius))
}

export function drawNebula(
  fb: Framebuffer,
  cam: Camera,
  e: Extract<Effect, { kind: 'nebula' }>,
  p: number,
  sx: number,
  sy: number,
  keep: number,
): void {
  const radius = e.radius * cam.zoom
  if (radius <= 0) {
    return
  }
  const thin = Math.min(keep, nebulaHazeKeep(radius, fb.width, fb.height))
  const near = smoothstep(NEBULA_NEAR[0], NEBULA_NEAR[1], (2 * radius) / Math.hypot(fb.width, fb.height))
  const fade = (1 - p) * (1 - p) * (1 - near * (1 - smoothstep(0, NEBULA_NEAR_RISE_S, p * e.duration)))
  const ramp = RAMP[e.ramp]
  const reach = Math.ceil(radius)
  const x0 = Math.max(0, sx - reach)
  const x1 = Math.min(fb.width - 1, sx + reach)
  const y0 = Math.max(0, sy - reach)
  const y1 = Math.min(fb.height - 1, sy + reach)
  for (let py = y0; py <= y1; py++) {
    const dy = py - sy
    for (let px = x0; px <= x1; px++) {
      const dx = px - sx
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d >= radius || (thin < 1 && hash32(e.seed ^ NEBULA_THIN_SALT, py * fb.width + px) / UINT32_RANGE >= thin)) {
        continue
      }
      const falloff = 1 - d / radius
      const envelope = falloff * falloff * fade
      if (envelope <= bayer(px, py) * NEBULA_THRESHOLD) {
        continue
      }
      const density = envelope * cloudNoise(px, py, e.seed)
      if (density <= bayer(px, py) * NEBULA_THRESHOLD) {
        continue
      }
      const index = rampIndex(ramp, density, px, py)
      fb.set(px, py, index)
      fb.emit(px, py, index, NEBULA_EMIT * density)
    }
  }
}
