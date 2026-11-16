import { hash32 } from '../sim/rng'
import { bayer, rampIndex } from './dither'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { RAMP } from './palette'
import { emitDisc, fillCircle } from './raster'

export type NebulaRamp = 'magenta' | 'warm' | 'cool'

export type Effect =
  | { kind: 'shockwave'; x: number; y: number; born: number; duration: number; maxRadius: number; color: number }
  | { kind: 'flash'; x: number; y: number; born: number; duration: number; radius: number; color: number }
  | {
      kind: 'nebula'
      x: number
      y: number
      born: number
      duration: number
      radius: number
      ramp: NebulaRamp
      seed: number
    }

const RING_HALF_THICKNESS = 1.5
const SHOCK_EMIT = 0.4
const FLASH_EMIT = 3
const MIN_FILL_RADIUS = 0.75
const NEBULA_EMIT = 0.05
const NEBULA_THRESHOLD = 0.9
const NEBULA_OCTAVES: readonly { cell: number; weight: number }[] = [
  { cell: 24, weight: 0.6 },
  { cell: 9, weight: 0.4 },
]
const LATTICE_MUL = 0x27d4eb2d
const UINT32_SCALE = 1 / 4294967296

function progressOf(e: Effect, time: number): number {
  if (e.duration <= 0) {
    return 1
  }
  const p = (time - e.born) / e.duration
  return p < 0 ? 0 : p > 1 ? 1 : p
}

export class Effects {
  readonly list: Effect[] = []

  add(e: Effect): void {
    this.list.push(e)
  }

  update(time: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]
      if (time - e.born >= e.duration) {
        this.list.splice(i, 1)
      }
    }
  }

  draw(fb: Framebuffer, cam: Camera, time: number): void {
    for (const e of this.list) {
      const p = progressOf(e, time)
      const sx = Math.round(cam.worldToScreenX(e.x))
      const sy = Math.round(cam.worldToScreenY(e.y))
      switch (e.kind) {
        case 'shockwave':
          drawShockwave(fb, cam, e, p, sx, sy)
          break
        case 'flash':
          drawFlash(fb, cam, e, p, sx, sy)
          break
        case 'nebula':
          drawNebula(fb, cam, e, p, sx, sy)
          break
      }
    }
  }
}

function drawShockwave(
  fb: Framebuffer,
  cam: Camera,
  e: Extract<Effect, { kind: 'shockwave' }>,
  p: number,
  sx: number,
  sy: number,
): void {
  const eased = 1 - Math.pow(1 - p, 3)
  const radius = e.maxRadius * eased * cam.zoom
  const density = 1 - p
  const inner = radius - RING_HALF_THICKNESS
  const outer = radius + RING_HALF_THICKNESS
  const reach = Math.ceil(Math.max(0, outer))
  const x0 = Math.max(0, sx - reach)
  const x1 = Math.min(fb.width - 1, sx + reach)
  const y0 = Math.max(0, sy - reach)
  const y1 = Math.min(fb.height - 1, sy + reach)
  for (let py = y0; py <= y1; py++) {
    const dy = py - sy
    for (let px = x0; px <= x1; px++) {
      const dx = px - sx
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d < inner || d > outer || density <= bayer(px, py)) {
        continue
      }
      fb.set(px, py, e.color)
      fb.emit(px, py, e.color, SHOCK_EMIT * (1 - p))
    }
  }
}

function drawFlash(
  fb: Framebuffer,
  cam: Camera,
  e: Extract<Effect, { kind: 'flash' }>,
  p: number,
  sx: number,
  sy: number,
): void {
  const radius = e.radius * cam.zoom
  const fade = 1 - p
  emitDisc(fb, sx, sy, radius, e.color, FLASH_EMIT * fade * fade)
  const core = radius * fade
  if (core >= MIN_FILL_RADIUS) {
    fillCircle(fb, sx, sy, core, e.color)
  }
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

function drawNebula(
  fb: Framebuffer,
  cam: Camera,
  e: Extract<Effect, { kind: 'nebula' }>,
  p: number,
  sx: number,
  sy: number,
): void {
  const radius = e.radius * cam.zoom
  if (radius <= 0) {
    return
  }
  const fade = (1 - p) * (1 - p)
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
      if (d >= radius) {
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
