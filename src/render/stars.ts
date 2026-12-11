import { hash32 } from '../sim/rng'
import type { Framebuffer } from './framebuffer'
import { bayer } from './dither'
import { C, RAMP } from './palette'
import { emitDisc, line, rampCircle } from './raster'
import { SWARM_FLUX_CUT } from './swarmStar.constants'
import { swarmCore } from './swarmStars'

const TONE_MASSES = [1, 3, 12, 40, 150]
const TONE_VALUES = [0, 0.3, 0.55, 0.8, 1]
const TONE_LOG_MASSES = TONE_MASSES.map((mass) => Math.log10(mass))
const HALO_BASE = 4
const HALO_PER_PIXEL = 3
const HALO_MASS_GAIN = 0.4
const HALO_MASS_BASE = 0.3
const TAU = 2 * Math.PI
const TWINKLE_PERIOD_S = 3.5
const TWINKLE_PERIOD_SPREAD = 0.4
const TWINKLE_SALT = 0x7e11
const TWINKLE_THRESHOLD = 0.99
const STAR_POINT_CORE_PX = 1.25
const TWINKLE_HALO_GAIN = 0.15
const TWINKLE_CROSS_START = 0.9
const TWINKLE_CROSS_MIN_CORE = 3
const FAR_TONE_FLOOR = 0.34
const GIANT_SCALE = 2.5
const GIANT_PULSE_PERIOD = 5
const GIANT_PULSE_SPREAD = 0.3
const GIANT_PULSE_SALT = 0x3c6e
const GIANT_PULSE_DEPTH = 0.1
const GIANT_TONE = 0.12
const GIANT_HALO_BASE = 6
const GIANT_HALO_PER_PIXEL = 4
const GIANT_HALO_STRENGTH = 1.1
const GIANT_HALO_FLOOR = 0.7
const WHITE_DWARF_HALO_RADIUS = 3
const WHITE_DWARF_HALO_STRENGTH = 0.35
const PULSAR_GLOW_RADIUS = 1.5
const PULSAR_GLOW_STRENGTH = 0.25
const PULSAR_MIN_PERIOD = 1.2
const PULSAR_PERIOD_SPAN = 1.4
const PULSAR_SALT = 0x51a7
const PULSAR_BEAM_NEAR = 2
const PULSAR_BEAM_FAR = 5
const PULSAR_SWEEP_SHARPNESS = 12
const PULSAR_FLASH_THRESHOLD = 0.5
const PULSAR_FLASH_RADIUS = 1.5
const PULSAR_FLASH_STRENGTH = 0.5
const UINT32_SCALE = 1 / 4294967296
export const STAR_CORE_CAP_PX = 5
export const GIANT_CORE_CAP_PX = 2 * STAR_CORE_CAP_PX

export function starTone(mass: number): number {
  const x = Math.log10(Math.max(mass, 1))
  const last = TONE_LOG_MASSES.length - 1
  if (x <= TONE_LOG_MASSES[0]) {
    return TONE_VALUES[0]
  }
  for (let k = 1; k <= last; k++) {
    if (x <= TONE_LOG_MASSES[k]) {
      const t = (x - TONE_LOG_MASSES[k - 1]) / (TONE_LOG_MASSES[k] - TONE_LOG_MASSES[k - 1])
      return TONE_VALUES[k - 1] + t * (TONE_VALUES[k] - TONE_VALUES[k - 1])
    }
  }
  return TONE_VALUES[last]
}

export function starCorePx(radiusPx: number): number {
  return Math.max(1, Math.min(radiusPx, STAR_CORE_CAP_PX))
}

function unitHash(id: number, salt: number): number {
  return hash32(id, salt) * UINT32_SCALE
}

let twinkleStill = false

export function setTwinkleStill(on: boolean): void {
  twinkleStill = on
}

export function twinkleAngle(id: number, realTime: number): number {
  const period = TWINKLE_PERIOD_S * (1 + TWINKLE_PERIOD_SPREAD * (2 * unitHash(id, TWINKLE_SALT) - 1))
  const t = twinkleStill ? 0 : realTime
  return (TAU * t) / period + TAU * unitHash(id, TWINKLE_SALT + 1)
}

export function twinkleWave(id: number, realTime: number): number {
  return Math.sin(twinkleAngle(id, realTime))
}

export function twinkleBright(id: number, realTime: number): boolean {
  return twinkleWave(id, realTime) > TWINKLE_THRESHOLD
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

export function giantPulse(realTime: number, id = 0): number {
  if (twinkleStill) {
    return 1
  }
  const period = GIANT_PULSE_PERIOD * (1 + GIANT_PULSE_SPREAD * (2 * unitHash(id, GIANT_PULSE_SALT) - 1))
  const phase = TAU * unitHash(id, GIANT_PULSE_SALT + 1)
  return 1 + GIANT_PULSE_DEPTH * Math.sin((TAU * realTime) / period + phase)
}

export function giantCorePx(radiusPx: number, pulse: number): number {
  return Math.max(1, Math.min(radiusPx * GIANT_SCALE * pulse, GIANT_CORE_CAP_PX))
}

function snappedStarIndex(t: number): number {
  const clamped = t < 0 ? 0 : t > 1 ? 1 : t
  return RAMP.star[Math.round(clamped * (RAMP.star.length - 1))]
}

function drawStarCore(fb: Framebuffer, sx: number, sy: number, core: number, colour: number, dim: number): void {
  if (core < STAR_POINT_CORE_PX) {
    const px = Math.round(sx)
    const py = Math.round(sy)
    if (dim >= 1 || dim > bayer(px, py)) {
      fb.set(px, py, colour)
    }
    return
  }
  rampCircle(fb, sx, sy, core, [colour], 0, dim)
}

/* `haloDim` and `lift` serve the wide view: a star there keeps its point at full strength, its halo thinned to `haloDim`, and a faint (red) star lifted toward orange by `lift` so an old galaxy's core still reads as star light. */
export function drawStar(
  fb: Framebuffer,
  sx: number,
  sy: number,
  radiusPx: number,
  mass: number,
  realTime: number,
  id: number,
  dim = 1,
  haloMass = mass,
  grow = 1,
  haloDim = dim,
  lift = 0,
  swarm = 0,
): void {
  const core = starCorePx(radiusPx)
  const wave = twinkleWave(id, realTime)
  const tone = starTone(mass)
  const colour = swarm > 0 ? swarmCore(tone, swarm) : snappedStarIndex(tone + Math.max(0, FAR_TONE_FLOOR - tone) * lift)
  const flux = swarm > 0 ? 1 - SWARM_FLUX_CUT * Math.min(1, swarm) : 1
  drawStarCore(fb, sx, sy, core * grow, colour, dim)
  emitDisc(
    fb,
    sx,
    sy,
    HALO_BASE + HALO_PER_PIXEL * core,
    colour,
    (HALO_MASS_BASE + HALO_MASS_GAIN * Math.log10(1 + haloMass)) * haloDim * flux * (1 + TWINKLE_HALO_GAIN * wave),
  )
  if (core >= TWINKLE_CROSS_MIN_CORE && dim >= 1 && swarm === 0) {
    const arm = Math.round((1 + core) * smoothstep(TWINKLE_CROSS_START, 1, wave))
    if (arm > 0) {
      drawTwinkle(fb, sx, sy, arm)
    }
  }
}

function drawTwinkle(fb: Framebuffer, sx: number, sy: number, arm: number): void {
  const cx = Math.round(sx)
  const cy = Math.round(sy)
  for (let k = -arm; k <= arm; k++) {
    fb.set(cx + k, cy, C.ice)
    fb.set(cx, cy + k, C.ice)
  }
}

export function drawGiant(
  fb: Framebuffer,
  sx: number,
  sy: number,
  radiusPx: number,
  life: number,
  realTime: number,
  id: number,
  dim = 1,
  grow = 1,
  swarm = 0,
): void {
  const pulse = giantPulse(realTime, id)
  const core = giantCorePx(radiusPx, pulse)
  const colour = swarm > 0 ? swarmCore(GIANT_TONE, swarm) : snappedStarIndex(GIANT_TONE)
  const flux = swarm > 0 ? 1 - SWARM_FLUX_CUT * Math.min(1, swarm) : 1
  drawStarCore(fb, sx, sy, core * grow, colour, dim)
  const swell = GIANT_HALO_FLOOR + (1 - GIANT_HALO_FLOOR) * Math.min(1, Math.max(0, life))
  emitDisc(fb, sx, sy, GIANT_HALO_BASE + GIANT_HALO_PER_PIXEL * core, swarm > 0 ? colour : C.starOrange, GIANT_HALO_STRENGTH * swell * pulse * dim * flux)
}

export function drawWhiteDwarf(fb: Framebuffer, sx: number, sy: number): void {
  const cx = Math.round(sx)
  const cy = Math.round(sy)
  emitDisc(fb, sx, sy, WHITE_DWARF_HALO_RADIUS, C.starBlue, WHITE_DWARF_HALO_STRENGTH)
  fb.set(cx + 1, cy, C.ice)
  fb.set(cx - 1, cy, C.ice)
  fb.set(cx, cy + 1, C.ice)
  fb.set(cx, cy - 1, C.ice)
  fb.set(cx, cy, C.white)
}

const QUIET_NEUTRON_GLOW_RADIUS = 2
const QUIET_NEUTRON_GLOW_STRENGTH = 0.08

/* A neutron star past its pulsar years: a dim point with a faint glow, nothing sweeping. */
export function drawQuietNeutron(fb: Framebuffer, sx: number, sy: number): void {
  emitDisc(fb, sx, sy, QUIET_NEUTRON_GLOW_RADIUS, C.starBlue, QUIET_NEUTRON_GLOW_STRENGTH)
  fb.set(Math.round(sx), Math.round(sy), C.slate)
}

export function pulsarPeriod(id: number): number {
  return PULSAR_MIN_PERIOD + PULSAR_PERIOD_SPAN * hash32(id, PULSAR_SALT) * UINT32_SCALE
}

export function drawPulsar(fb: Framebuffer, sx: number, sy: number, id: number, realTime: number): void {
  const cx = Math.round(sx)
  const cy = Math.round(sy)
  const period = pulsarPeriod(id)
  const phase = hash32(id, PULSAR_SALT + 1) * UINT32_SCALE * 2 * Math.PI
  const t = twinkleStill ? 0 : realTime
  const angle = (2 * Math.PI * t) / period + phase
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  emitDisc(fb, sx, sy, PULSAR_GLOW_RADIUS, C.cyan, PULSAR_GLOW_STRENGTH)
  fb.set(cx + 1, cy, C.teal)
  fb.set(cx - 1, cy, C.teal)
  fb.set(cx, cy + 1, C.teal)
  fb.set(cx, cy - 1, C.teal)
  for (const sign of [1, -1]) {
    const dx = cos * sign
    const dy = sin * sign
    line(
      fb,
      Math.round(cx + dx * PULSAR_BEAM_NEAR),
      Math.round(cy + dy * PULSAR_BEAM_NEAR),
      Math.round(cx + dx * PULSAR_BEAM_FAR),
      Math.round(cy + dy * PULSAR_BEAM_FAR),
      C.cyan,
    )
  }
  const sweep = Math.pow(Math.max(0, cos), PULSAR_SWEEP_SHARPNESS)
  if (!twinkleStill && sweep > PULSAR_FLASH_THRESHOLD) {
    fb.set(cx, cy, C.white)
    emitDisc(fb, sx, sy, PULSAR_FLASH_RADIUS, C.cyan, PULSAR_FLASH_STRENGTH * sweep)
  } else {
    fb.set(cx, cy, C.cyan)
  }
}
