import { bayer, rampIndex } from './dither'
import type { Camera } from './camera'
import { type CloudLayer } from './cloudLayer'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { emitDisc, fillCircle, line } from './raster'
import { depositShellAt, drawShellAt, type CloudShellLook, type ShellStyle, novaRadius, planetaryRadius, REMNANT_MAX_WORLD, sedovRadius } from './shells'
import { FLARE_S } from './effectsSpawn'
import type { Effect } from './effectsSpawn'

export const BURST_GROW_S = 0.4

const BURST_EMIT = 2

const HAZE_EMIT = 0.25

const JET_PX = 16

const JET_EMIT = 0.15

const VENT_JET_BOOST = 1.3

const VENT_JET_LENGTH = 1.25

const NOVA_RISE_S = 1.5

const NOVA_GLOW_PX = 9

const NOVA_GLOW_EMIT = 1.4

const NOVA_SHELL_EMIT = 0.45

const NOVA_RAMP: readonly number[] = [C.ice, C.cyan, C.teal]

const TYPE_IA_PX = 7

const TYPE_IA_EMIT = 2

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

const REMNANT_GAIN = 0.9

const REMNANT_CLOUD: CloudShellLook = { rim: [0.8, 0.95, 1], interior: [0.55, 0.75, 1], filament: [1, 0.42, 0.28] }

const PLANETARY_GAIN = 0.8

const PLANETARY_CLOUD: CloudShellLook = { rim: [0.95, 0.42, 0.33], interior: [0.45, 0.9, 0.85], filament: null }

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

export function drawRemnant(fb: Framebuffer, clouds: CloudLayer, env: number, age: number, duration: number, sx: number, sy: number, zoom: number, seed: number): void {
  const rPx = sedovRadius(age, duration, REMNANT_MAX_WORLD) * zoom
  drawShellAt(fb, sx, sy, rPx, env, Math.min(1, age / duration), REMNANT_STYLE, seed)
  depositShellAt(clouds, sx, sy, rPx, env * REMNANT_GAIN, REMNANT_CLOUD, seed)
}

export function drawPlanetary(fb: Framebuffer, clouds: CloudLayer, env: number, age: number, duration: number, sx: number, sy: number, zoom: number, seed: number): void {
  const rPx = planetaryRadius(age) * zoom
  drawShellAt(fb, sx, sy, rPx, env, Math.min(1, age / duration), PLANETARY_STYLE, seed)
  depositShellAt(clouds, sx, sy, rPx, env * PLANETARY_GAIN, PLANETARY_CLOUD, seed)
}

export function drawShockwave(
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

export function drawFlash(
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

export function drawBurst(fb: Framebuffer, e: Extract<Effect, { kind: 'burst' }>, time: number, sx: number, sy: number): void {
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

export function drawShell(fb: Framebuffer, e: Extract<Effect, { kind: 'shell' }>, p: number, sx: number, sy: number, zoom: number): void {
  drawShellAt(fb, sx, sy, sedovRadius(p, 1, e.maxWorld) * zoom, 1 - p, p, REMNANT_STYLE, e.seed ?? 0)
}

export function drawHaze(fb: Framebuffer, e: Extract<Effect, { kind: 'haze' }>, p: number, sx: number, sy: number, zoom: number): void {
  drawShellAt(fb, sx, sy, planetaryRadius(p * e.duration) * zoom, 0.45 * (1 - p), p, PLANETARY_STYLE, e.seed ?? 0)
}

export function drawJet(fb: Framebuffer, e: Extract<Effect, { kind: 'jet' }>, p: number, sx: number, sy: number): void {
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

export function drawNova(fb: Framebuffer, e: Extract<Effect, { kind: 'nova' }>, p: number, sx: number, sy: number, zoom: number): void {
  const age = p * e.duration
  const rise = Math.min(1, age / Math.min(NOVA_RISE_S, e.duration))
  const brighten = 1 - Math.pow(1 - rise, 3)
  emitDisc(fb, sx, sy, NOVA_GLOW_PX, C.starYellow, NOVA_GLOW_EMIT * brighten * (1 - p))
  if (e.shellWorld > 0) {
    drawShellAt(fb, sx, sy, novaRadius(p, e.shellWorld) * zoom, 1 - p, p, NOVA_STYLE, e.seed ?? 0)
  }
}

export function drawTypeIa(fb: Framebuffer, p: number, sx: number, sy: number): void {
  const fade = 1 - p
  emitDisc(fb, sx, sy, TYPE_IA_PX, C.white, TYPE_IA_EMIT * fade * fade)
  const core = TYPE_IA_PX * 0.3 * fade
  if (core >= MIN_FILL_RADIUS) {
    fillCircle(fb, sx, sy, core, C.white)
  }
  ringDithered(fb, sx, sy, Math.max(1, TYPE_IA_PX * (0.4 + 0.6 * p)), fade, [C.starWhiteBlue], p, SHOCK_EMIT * fade)
}

export function drawDisruption(fb: Framebuffer, e: Extract<Effect, { kind: 'disruption' }>, time: number, sx: number, sy: number): void {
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
