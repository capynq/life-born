import type { SimEvent } from '../engine/events'
import type { TidalFields } from '../features/binaries'
import { hash32 } from '../sim/rng'
import { isDisruption } from '../systems/pairDisplay'
import { bayer, rampIndex } from './dither'
import type { Camera } from './camera'
import { CLOUD_FACTOR, CLOUD_SHIFT, type CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { C, PALETTE_RGB, RAMP } from './palette'
import { emitDisc, fillCircle, line } from './raster'
import { depositShellAt, drawShellAt, type CloudShellLook, type ShellStyle, NOVA_MAX_WORLD, novaRadius, planetaryRadius, REMNANT_MAX_WORLD, sedovRadius, shellSeed } from './shells'

export type NebulaRamp = 'magenta' | 'warm' | 'cool'

export const EFFECT_CAP = 32
export const EFFECT_TYPE_CAP = 6
export const FAST_EFFECT_SPEED = 16

export const EFFECT_TIMINGS = {
  burst: 2,
  shell: 3,
  haze: 5,
  jet: 0.6,
} as const

export const BURST_GROW_S = 0.4
const BURST_PX = 8
const BURST_EMIT = 2
const HAZE_EMIT = 0.25
const JET_PX = 16
const JET_EMIT = 0.15
const VENT_JET_DURATION = 1.25
const VENT_JET_BOOST = 1.3
const VENT_JET_LENGTH = 1.25
const NOVA_S = 20
const NOVA_RISE_S = 1.5
const NOVA_GLOW_PX = 9
const NOVA_GLOW_EMIT = 1.4
const NOVA_SHELL_EMIT = 0.45
const NOVA_RAMP: readonly number[] = [C.ice, C.cyan, C.teal]
const TYPE_IA_S = 2.2
const TYPE_IA_PX = 7
const TYPE_IA_EMIT = 2
const DISRUPT_S = 20
const FLARE_S = 0.6
const STREAM_S = 3
const STREAM_PX = 14
const STREAM_BEND_PX = 4
const STREAM_DENSITY = 0.6
const STREAM_EMIT = 0.3
const FLARE_PX = 6
const FLARE_EMIT = 2.2
const ACCRETION_GLOW_PX = 3
const ACCRETION_GLOW_EMIT = 0.8
const ACCRETION_DECAY = 5 / 3
const ACCRETION_FLOOR = 0.02
const FAST_S = 0.6
const ANGLE_SALT = 0x5d1f
export const MEMORY_S = 7
export const MEMORY_RAMP_S = 1.5
export const MEMORY_TAU_S = 1.2
export const MEMORY_CAP = 24
const HAZE_STALL_S = 0.25
const MEMORY_KINDS: ReadonlySet<Effect['kind']> = new Set<Effect['kind']>(['nursery', 'remnant', 'planetary'])
const NURSERY_PX = 14
const NURSERY_GAIN = 0.9
const NURSERY_RGB: readonly [number, number, number] = [1, 0.45, 0.72]
const REMNANT_GAIN = 0.9
const REMNANT_CLOUD: CloudShellLook = { rim: [0.8, 0.95, 1], interior: [0.55, 0.75, 1], filament: [1, 0.42, 0.28] }
const PLANETARY_GAIN = 0.8
const PLANETARY_CLOUD: CloudShellLook = { rim: [0.95, 0.42, 0.33], interior: [0.45, 0.9, 0.85], filament: null }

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
  | { kind: 'shell'; x: number; y: number; born: number; duration: number; maxWorld: number; seed?: number }
  | { kind: 'haze'; x: number; y: number; born: number; duration: number; seed?: number }
  | { kind: 'jet'; x: number; y: number; born: number; duration: number; angle: number; holeId: number; vent?: boolean }
  | { kind: 'nova'; x: number; y: number; born: number; duration: number; shellWorld: number; seed?: number }
  | { kind: 'nursery'; x: number; y: number; born: number; duration: number }
  | { kind: 'remnant'; x: number; y: number; born: number; duration: number; seed?: number }
  | { kind: 'planetary'; x: number; y: number; born: number; duration: number; seed?: number }
  | { kind: 'typeIa'; x: number; y: number; born: number; duration: number }
  | { kind: 'disruption'; x: number; y: number; born: number; duration: number; angle: number; streamS: number }

export interface EffectContext {
  fast: boolean
  holeMass?: number | undefined
  capped?: boolean
  clouds?: boolean
}

const NORMAL_EFFECTS: EffectContext = { fast: false }
const LIMITED_KINDS: ReadonlySet<Effect['kind']> = new Set<Effect['kind']>(['nova', 'typeIa', 'disruption'])

const RING_HALF_THICKNESS = 1.5
const SHOCK_EMIT = 0.4
const SHELL_EMIT = 0.5
const FLASH_EMIT = 3
const FLASH_CORE_CAP_PX = 32
const FLASH_GLOW_CAP_PX = 40
const MIN_FILL_RADIUS = 0.75
const REMNANT_STYLE: ShellStyle = { rim: [C.cyan, C.ice, C.white], interior: C.starWhiteBlue, filament: C.starRed, emit: SHELL_EMIT }
const PLANETARY_STYLE: ShellStyle = { rim: [C.ember, C.starRed], interior: C.teal, filament: -1, emit: HAZE_EMIT }
const NOVA_STYLE: ShellStyle = { rim: NOVA_RAMP, interior: -1, filament: -1, emit: NOVA_SHELL_EMIT }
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

function progressOf(e: Effect, time: number): number {
  if (e.duration <= 0) {
    return 1
  }
  const p = (time - e.born) / e.duration
  return p < 0 ? 0 : p > 1 ? 1 : p
}

function holeAngle(holeId: number): number {
  return (2 * Math.PI * hash32(holeId, ANGLE_SALT)) / 4294967296
}

export function effectsFor(event: SimEvent, born: number, context: EffectContext = NORMAL_EFFECTS): Effect[] {
  if (event.type === 'nova') {
    return [
      {
        kind: 'nova',
        x: event.x,
        y: event.y,
        born,
        duration: context.fast ? FAST_S : NOVA_S,
        shellWorld: context.fast ? 0 : NOVA_MAX_WORLD,
        seed: shellSeed(event.id, event.time),
      },
    ]
  }
  if (event.type === 'typeIa') {
    return [{ kind: 'typeIa', x: event.x, y: event.y, born, duration: context.fast ? FAST_S : TYPE_IA_S }]
  }
  if (event.type === 'blackHoleCapture') {
    const tidal = (event as Partial<TidalFields> & typeof event).tidal
    if (!isDisruption(tidal, context.holeMass)) {
      return []
    }
    const angle = (event as Partial<TidalFields> & typeof event).angle ?? holeAngle(event.holeId)
    return [
      {
        kind: 'disruption',
        x: event.x,
        y: event.y,
        born,
        duration: context.fast ? FLARE_S : DISRUPT_S,
        angle,
        streamS: context.fast ? 0 : STREAM_S,
      },
    ]
  }
  if (event.type === 'starBorn') {
    return context.clouds === true ? [{ kind: 'nursery', x: event.x, y: event.y, born, duration: MEMORY_S }] : []
  }
  if (event.type === 'starDied') {
    if (event.supernova) {
      const seed = shellSeed(event.id, event.time)
      const shell: Effect[] = [
        {
          kind: 'burst',
          x: event.x,
          y: event.y,
          born,
          duration: EFFECT_TIMINGS.burst,
          radius: BURST_PX,
          color: C.white,
        },
        { kind: 'shell', x: event.x, y: event.y, born, duration: EFFECT_TIMINGS.shell, maxWorld: REMNANT_MAX_WORLD, seed },
      ]
      if (context.clouds === true) {
        shell.push({ kind: 'remnant', x: event.x, y: event.y, born, duration: MEMORY_S, seed })
      }
      return shell
    }
    if (event.end === 'whiteDwarf') {
      const seed = shellSeed(event.id, event.time)
      const dwarf: Effect[] = [{ kind: 'haze', x: event.x, y: event.y, born, duration: EFFECT_TIMINGS.haze, seed }]
      if (context.clouds === true) {
        dwarf.push({ kind: 'planetary', x: event.x, y: event.y, born, duration: MEMORY_S, seed })
      }
      return dwarf
    }
    return []
  }
  if (event.type === 'blackHoleJet') {
    const vent = context.capped === true
    return [
      {
        kind: 'jet',
        x: event.x,
        y: event.y,
        born,
        duration: vent ? EFFECT_TIMINGS.jet * VENT_JET_DURATION : EFFECT_TIMINGS.jet,
        angle: event.angle,
        holeId: event.id,
        vent,
      },
    ]
  }
  return []
}

export class Effects {
  readonly list: Effect[] = []
  readonly memories: Effect[] = []
  private frozen = 0
  private lastTime = Number.NaN
  private simSeen: number | undefined = undefined
  private simMoved = Number.NaN
  private readonly frozenAtBirth = new WeakMap<Effect, number>()

  add(e: Effect): void {
    this.frozenAtBirth.set(e, this.frozen)
    if (MEMORY_KINDS.has(e.kind)) {
      while (this.memories.length >= MEMORY_CAP) {
        this.memories.shift()
      }
      this.memories.push(e)
      return
    }
    if (e.kind === 'jet') {
      this.removeWhere((other) => other.kind === 'jet' && other.holeId === e.holeId)
    }
    if (LIMITED_KINDS.has(e.kind)) {
      this.trimKind(e.kind, EFFECT_TYPE_CAP - 1)
    }
    while (this.list.length >= EFFECT_CAP) {
      this.list.shift()
    }
    this.list.push(e)
  }

  private trimKind(kind: Effect['kind'], keep: number): void {
    let count = 0
    for (const other of this.list) {
      if (other.kind === kind) {
        count++
      }
    }
    for (let i = 0; i < this.list.length && count > keep; ) {
      if (this.list[i].kind === kind) {
        this.list.splice(i, 1)
        count--
      } else {
        i++
      }
    }
  }

  private removeWhere(predicate: (e: Effect) => boolean): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (predicate(this.list[i])) {
        this.list.splice(i, 1)
      }
    }
  }

  update(time: number, sim?: number): void {
    this.advanceFrozen(time, sim)
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]
      const done = e.kind === 'nebula' ? this.ageOf(e, time) >= e.duration : time - e.born >= e.duration
      if (done) {
        this.list.splice(i, 1)
      }
    }
    for (let i = this.memories.length - 1; i >= 0; i--) {
      const e = this.memories[i]
      if (this.ageOf(e, time) >= e.duration) {
        this.memories.splice(i, 1)
      }
    }
  }

  private advanceFrozen(time: number, sim: number | undefined): void {
    if (sim === undefined || sim !== this.simSeen) {
      this.simSeen = sim
      this.simMoved = time
    }
    const from = Math.max(this.lastTime, this.simMoved + HAZE_STALL_S)
    if (time > from) {
      this.frozen += time - from
    }
    this.lastTime = time
  }

  private ageOf(e: Effect, time: number): number {
    return time - e.born - (this.frozen - (this.frozenAtBirth.get(e) ?? this.frozen))
  }

  draw(fb: Framebuffer, cam: Camera, time: number, nebulaKeep = 1, clouds: CloudLayer | null = null): void {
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
          if (clouds !== null) {
            drawNebulaCloud(fb, clouds, cam, e, memoryEnvelope(this.ageOf(e, time), e.duration), sx, sy, nebulaKeep)
          } else {
            drawNebula(fb, cam, e, p, sx, sy, nebulaKeep)
          }
          break
        case 'burst':
          drawBurst(fb, e, time, sx, sy)
          break
        case 'shell':
          if (clouds === null) {
            drawShell(fb, e, p, sx, sy, cam.zoom)
          }
          break
        case 'haze':
          if (clouds === null) {
            drawHaze(fb, e, p, sx, sy, cam.zoom)
          }
          break
        case 'jet':
          drawJet(fb, e, p, sx, sy)
          break
        case 'nova':
          drawNova(fb, e, p, sx, sy, cam.zoom)
          break
        case 'typeIa':
          drawTypeIa(fb, p, sx, sy)
          break
        case 'disruption':
          drawDisruption(fb, e, time, sx, sy)
          break
      }
    }
    if (clouds === null) {
      return
    }
    for (const e of this.memories) {
      const age = this.ageOf(e, time)
      const env = memoryEnvelope(age, e.duration)
      if (env <= 0) {
        continue
      }
      const sx = Math.round(cam.worldToScreenX(e.x))
      const sy = Math.round(cam.worldToScreenY(e.y))
      switch (e.kind) {
        case 'nursery':
          drawNursery(clouds, env, sx, sy)
          break
        case 'remnant':
          drawRemnant(fb, clouds, env, age, e.duration, sx, sy, cam.zoom, e.seed ?? 0)
          break
        case 'planetary':
          drawPlanetary(fb, clouds, env, age, e.duration, sx, sy, cam.zoom, e.seed ?? 0)
          break
      }
    }
  }
}

export function memoryEnvelope(age: number, duration: number): number {
  if (age < 0 || age >= duration) {
    return 0
  }
  const rise = Math.min(1, age / MEMORY_RAMP_S)
  const smooth = rise * rise * (3 - 2 * rise)
  return smooth * Math.exp(-Math.max(0, age - MEMORY_RAMP_S) / MEMORY_TAU_S)
}

function drawNebulaCloud(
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

function drawNursery(clouds: CloudLayer, env: number, sx: number, sy: number): void {
  const sigma = NURSERY_PX / 2
  forEachCell(clouds, sx, sy, NURSERY_PX, (cx, cy, dx, dy) => {
    const r2 = (dx * dx + dy * dy) / (sigma * sigma)
    if (r2 > 9) {
      return
    }
    clouds.depositGlow(cx, cy, NURSERY_RGB[0], NURSERY_RGB[1], NURSERY_RGB[2], Math.exp(-r2 / 2) * env * NURSERY_GAIN)
  })
}

function drawRemnant(fb: Framebuffer, clouds: CloudLayer, env: number, age: number, duration: number, sx: number, sy: number, zoom: number, seed: number): void {
  const rPx = sedovRadius(age, duration, REMNANT_MAX_WORLD) * zoom
  drawShellAt(fb, sx, sy, rPx, env, Math.min(1, age / duration), REMNANT_STYLE, seed)
  depositShellAt(clouds, sx, sy, rPx, env * REMNANT_GAIN, REMNANT_CLOUD, seed)
}

function drawPlanetary(fb: Framebuffer, clouds: CloudLayer, env: number, age: number, duration: number, sx: number, sy: number, zoom: number, seed: number): void {
  const rPx = planetaryRadius(age) * zoom
  drawShellAt(fb, sx, sy, rPx, env, Math.min(1, age / duration), PLANETARY_STYLE, seed)
  depositShellAt(clouds, sx, sy, rPx, env * PLANETARY_GAIN, PLANETARY_CLOUD, seed)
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
  emitDisc(fb, sx, sy, Math.min(radius, FLASH_GLOW_CAP_PX), e.color, FLASH_EMIT * fade * fade)
  const core = Math.min(radius, FLASH_CORE_CAP_PX) * fade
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

/* Once the cloud's screen radius passes the view half-diagonal, dot density falls as H / R, floored so the haze never vanishes. */
function nebulaHazeKeep(radius: number, width: number, height: number): number {
  const halfDiagonal = Math.hypot(width, height) / 2
  return Math.max(NEBULA_MIN_KEEP, Math.min(1, halfDiagonal / radius))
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
  const thin = Math.min(keep, nebulaHazeKeep(radius, fb.width, fb.height))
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

function drawBurst(fb: Framebuffer, e: Extract<Effect, { kind: 'burst' }>, time: number, sx: number, sy: number): void {
  const age = time - e.born
  if (age < 0) {
    return
  }
  const grow = Math.min(1, age / BURST_GROW_S)
  const radius = e.radius * (1 - Math.pow(1 - grow, 3))
  const fade = age <= BURST_GROW_S ? 1 : Math.max(0, 1 - (age - BURST_GROW_S) / (e.duration - BURST_GROW_S))
  const hot = age * 3 <= e.duration || e.color !== C.white
  const colour = hot ? e.color : C.starYellow
  emitDisc(fb, sx, sy, radius, colour, BURST_EMIT * fade)
  if (radius >= MIN_FILL_RADIUS) {
    fillCircle(fb, sx, sy, radius * fade, colour)
  }
}

function drawShell(fb: Framebuffer, e: Extract<Effect, { kind: 'shell' }>, p: number, sx: number, sy: number, zoom: number): void {
  drawShellAt(fb, sx, sy, sedovRadius(p, 1, e.maxWorld) * zoom, 1 - p, p, REMNANT_STYLE, e.seed ?? 0)
}

function drawHaze(fb: Framebuffer, e: Extract<Effect, { kind: 'haze' }>, p: number, sx: number, sy: number, zoom: number): void {
  drawShellAt(fb, sx, sy, planetaryRadius(p * e.duration) * zoom, 0.45 * (1 - p), p, PLANETARY_STYLE, e.seed ?? 0)
}

function drawJet(fb: Framebuffer, e: Extract<Effect, { kind: 'jet' }>, p: number, sx: number, sy: number): void {
  const boost = e.vent === true ? VENT_JET_BOOST : 1
  const density = 0.8 * (1 - p) * boost
  const length = JET_PX * Math.min(1, p * 2) * (e.vent === true ? VENT_JET_LENGTH : 1)
  const dx = Math.cos(e.angle)
  const dy = Math.sin(e.angle)
  for (const sign of [1, -1]) {
    const tipX = Math.round(sx + dx * length * sign)
    const tipY = Math.round(sy + dy * length * sign)
    line(fb, Math.round(sx + dx * 2 * sign), Math.round(sy + dy * 2 * sign), tipX, tipY, C.ice)
    emitDisc(fb, tipX, tipY, 2, C.ice, JET_EMIT * density)
  }
}

function drawNova(fb: Framebuffer, e: Extract<Effect, { kind: 'nova' }>, p: number, sx: number, sy: number, zoom: number): void {
  const age = p * e.duration
  const rise = Math.min(1, age / Math.min(NOVA_RISE_S, e.duration))
  const brighten = 1 - Math.pow(1 - rise, 3)
  emitDisc(fb, sx, sy, NOVA_GLOW_PX, C.starYellow, NOVA_GLOW_EMIT * brighten * (1 - p))
  if (e.shellWorld > 0) {
    drawShellAt(fb, sx, sy, novaRadius(p, e.shellWorld) * zoom, 1 - p, p, NOVA_STYLE, e.seed ?? 0)
  }
}

function drawTypeIa(fb: Framebuffer, p: number, sx: number, sy: number): void {
  const fade = 1 - p
  emitDisc(fb, sx, sy, TYPE_IA_PX, C.white, TYPE_IA_EMIT * fade * fade)
  const core = TYPE_IA_PX * 0.3 * fade
  if (core >= MIN_FILL_RADIUS) {
    fillCircle(fb, sx, sy, core, C.white)
  }
  ringDithered(fb, sx, sy, Math.max(1, TYPE_IA_PX * (0.4 + 0.6 * p)), fade, [C.starWhiteBlue], p, SHOCK_EMIT * fade)
}

function drawDisruption(fb: Framebuffer, e: Extract<Effect, { kind: 'disruption' }>, time: number, sx: number, sy: number): void {
  const age = time - e.born
  if (age < FLARE_S) {
    const f = 1 - age / FLARE_S
    emitDisc(fb, sx, sy, FLARE_PX, C.ice, FLARE_EMIT * f)
    if (FLARE_PX * f >= MIN_FILL_RADIUS) {
      fillCircle(fb, sx, sy, FLARE_PX * f * 0.4, C.white)
    }
  }
  if (e.streamS > 0 && age > FLARE_S) {
    const q = Math.min(1, (age - FLARE_S) / e.streamS)
    drawStream(fb, sx, sy, e.angle, q)
  }
  const after = age - FLARE_S - e.streamS
  if (e.streamS > 0 && after > 0) {
    const fade = Math.min(1, Math.pow(1 + after, -ACCRETION_DECAY))
    if (fade >= ACCRETION_FLOOR) {
      emitDisc(fb, sx, sy, ACCRETION_GLOW_PX, C.cyan, ACCRETION_GLOW_EMIT * fade)
    }
  }
}

function drawStream(fb: Framebuffer, sx: number, sy: number, angle: number, q: number): void {
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  const samples = Math.ceil(q * STREAM_PX * 2)
  for (let k = 0; k <= samples; k++) {
    const s = k / Math.max(1, samples)
    const along = STREAM_PX * (1 - s)
    const bend = STREAM_BEND_PX * Math.sin(Math.PI * s)
    const px = Math.round(sx + dx * along - dy * bend)
    const py = Math.round(sy + dy * along + dx * bend)
    if (px < 0 || py < 0 || px >= fb.width || py >= fb.height || STREAM_DENSITY <= bayer(px, py)) {
      continue
    }
    fb.set(px, py, C.ice)
    fb.emit(px, py, C.ice, STREAM_EMIT)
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
