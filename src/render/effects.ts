import type { SimEvent } from '../engine/events'
import { hash32 } from '../sim/rng'
import { bayer, rampIndex } from './dither'
import type { Camera } from './camera'
import type { Framebuffer } from './framebuffer'
import { C, RAMP } from './palette'
import { emitDisc, fillCircle, line } from './raster'

export type NebulaRamp = 'magenta' | 'warm' | 'cool'

export const EFFECT_CAP = 32

export const EFFECT_TIMINGS = {
  burst: 1.2,
  shell: 3,
  haze: 5,
  jet: 0.6,
} as const

export const BURST_GROW_S = 0.4
const BURST_PX = 12
const BURST_EMIT = 3
const SHELL_PX = 24
const SHELL_RAMP: readonly number[] = [C.peach, C.orchid, C.violet]
const HAZE_PX = 18
const HAZE_RAMP: readonly number[] = [C.cyan, C.teal, C.jungle]
const HAZE_EMIT = 0.25
const JET_PX = 16
const JET_EMIT = 0.15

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
  | { kind: 'burst'; x: number; y: number; born: number; duration: number; radius: number; color: number }
  | { kind: 'shell'; x: number; y: number; born: number; duration: number; maxRadius: number }
  | { kind: 'haze'; x: number; y: number; born: number; duration: number; maxRadius: number }
  | { kind: 'jet'; x: number; y: number; born: number; duration: number; angle: number; holeId: number }

const RING_HALF_THICKNESS = 1.5
const SHOCK_EMIT = 0.4
const SHELL_EMIT = 0.5
const FLASH_EMIT = 3
const MIN_FILL_RADIUS = 0.75
const NEBULA_EMIT = 0.05
const NEBULA_THRESHOLD = 0.9
const NEBULA_THIN_SALT = 0x6e6562
const UINT32_RANGE = 4294967296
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

export function effectsFor(event: SimEvent, born: number): Effect[] {
  if (event.type === 'starDied') {
    if (event.supernova) {
      return [
        {
          kind: 'burst',
          x: event.x,
          y: event.y,
          born,
          duration: EFFECT_TIMINGS.burst,
          radius: BURST_PX,
          color: C.white,
        },
        { kind: 'shell', x: event.x, y: event.y, born, duration: EFFECT_TIMINGS.shell, maxRadius: SHELL_PX },
      ]
    }
    if (event.end === 'whiteDwarf') {
      return [{ kind: 'haze', x: event.x, y: event.y, born, duration: EFFECT_TIMINGS.haze, maxRadius: HAZE_PX }]
    }
    return []
  }
  if (event.type === 'blackHoleJet') {
    return [
      {
        kind: 'jet',
        x: event.x,
        y: event.y,
        born,
        duration: EFFECT_TIMINGS.jet,
        angle: event.angle,
        holeId: event.id,
      },
    ]
  }
  return []
}

export class Effects {
  readonly list: Effect[] = []

  add(e: Effect): void {
    if (e.kind === 'jet') {
      this.removeWhere((other) => other.kind === 'jet' && other.holeId === e.holeId)
    }
    while (this.list.length >= EFFECT_CAP) {
      this.list.shift()
    }
    this.list.push(e)
  }

  private removeWhere(predicate: (e: Effect) => boolean): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (predicate(this.list[i])) {
        this.list.splice(i, 1)
      }
    }
  }

  update(time: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]
      if (time - e.born >= e.duration) {
        this.list.splice(i, 1)
      }
    }
  }

  draw(fb: Framebuffer, cam: Camera, time: number, nebulaKeep = 1): void {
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
          drawNebula(fb, cam, e, p, sx, sy, nebulaKeep)
          break
        case 'burst':
          drawBurst(fb, e, time, sx, sy)
          break
        case 'shell':
          drawShell(fb, e, p, sx, sy)
          break
        case 'haze':
          drawHaze(fb, e, p, sx, sy)
          break
        case 'jet':
          drawJet(fb, e, p, sx, sy)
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
  keep: number,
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
      if (d >= radius || (keep < 1 && hash32(e.seed ^ NEBULA_THIN_SALT, py * fb.width + px) / UINT32_RANGE >= keep)) {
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

function drawBurst(fb: Framebuffer, e: Extract<Effect, { kind: 'burst' }>, time: number, sx: number, sy: number): void {
  const age = time - e.born
  if (age < 0) {
    return
  }
  const grow = Math.min(1, age / BURST_GROW_S)
  const radius = e.radius * (1 - Math.pow(1 - grow, 3))
  const fade = age <= BURST_GROW_S ? 1 : Math.max(0, 1 - (age - BURST_GROW_S) / (e.duration - BURST_GROW_S))
  emitDisc(fb, sx, sy, radius, e.color, BURST_EMIT * fade)
  if (radius >= MIN_FILL_RADIUS) {
    fillCircle(fb, sx, sy, radius * fade, e.color)
  }
}

function drawShell(fb: Framebuffer, e: Extract<Effect, { kind: 'shell' }>, p: number, sx: number, sy: number): void {
  const radius = Math.max(1, e.maxRadius * (1 - Math.pow(1 - p, 2)))
  const density = 1 - p
  ringDithered(fb, sx, sy, radius, density, SHELL_RAMP, p, SHELL_EMIT * (1 - p))
}

function drawHaze(fb: Framebuffer, e: Extract<Effect, { kind: 'haze' }>, p: number, sx: number, sy: number): void {
  const radius = Math.max(1, e.maxRadius * (1 - Math.pow(1 - p, 2)))
  ringDithered(fb, sx, sy, radius, 0.45 * (1 - p), HAZE_RAMP, p, HAZE_EMIT * (1 - p))
}

function drawJet(fb: Framebuffer, e: Extract<Effect, { kind: 'jet' }>, p: number, sx: number, sy: number): void {
  const density = 0.8 * (1 - p)
  const length = JET_PX * Math.min(1, p * 2)
  const dx = Math.cos(e.angle)
  const dy = Math.sin(e.angle)
  for (const sign of [1, -1]) {
    const tipX = Math.round(sx + dx * length * sign)
    const tipY = Math.round(sy + dy * length * sign)
    line(fb, Math.round(sx + dx * 2 * sign), Math.round(sy + dy * 2 * sign), tipX, tipY, C.ice)
    emitDisc(fb, tipX, tipY, 2, C.ice, JET_EMIT * density)
  }
}

function ringDithered(
  fb: Framebuffer,
  sx: number,
  sy: number,
  radius: number,
  density: number,
  ramp: readonly number[],
  p: number,
  emit: number,
): void {
  if (density <= 0) {
    return
  }
  const inner = radius - RING_HALF_THICKNESS
  const outer = radius + RING_HALF_THICKNESS
  const reach = Math.ceil(outer)
  const x0 = Math.max(0, Math.round(sx) - reach)
  const x1 = Math.min(fb.width - 1, Math.round(sx) + reach)
  const y0 = Math.max(0, Math.round(sy) - reach)
  const y1 = Math.min(fb.height - 1, Math.round(sy) + reach)
  const cx = Math.round(sx)
  const cy = Math.round(sy)
  for (let py = y0; py <= y1; py++) {
    const dy = py - cy
    for (let px = x0; px <= x1; px++) {
      const dx = px - cx
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d < inner || d > outer || density <= bayer(px, py)) {
        continue
      }
      const index = rampIndex(ramp, p, px, py)
      fb.set(px, py, index)
      fb.emit(px, py, index, emit)
    }
  }
}
