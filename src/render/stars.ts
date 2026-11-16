import type { Framebuffer } from './framebuffer'
import { C, RAMP } from './palette'
import { emitDisc, rampCircle } from './raster'

const TONE_LOW_MASS = 12
const TONE_MID_MASS = 40
const TONE_HIGH_MASS = 150
const TONE_LOW = 0.25
const TONE_MID = 0.6
const TONE_HIGH = 1
const LOG_LOW = Math.log10(TONE_LOW_MASS)
const LOG_MID = Math.log10(TONE_MID_MASS)
const LOG_HIGH = Math.log10(TONE_HIGH_MASS)
const HALO_BASE = 4
const HALO_PER_PIXEL = 3
const HALO_MASS_GAIN = 0.4
const HALO_MASS_BASE = 0.6
const TWINKLE_RATE = 2 * Math.PI
const TWINKLE_THRESHOLD = 0.97
const TWINKLE_ARM = 2

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t
}

export function starTone(mass: number): number {
  const x = Math.log10(Math.max(mass, 1))
  if (x < LOG_MID) {
    return clamp01(TONE_LOW + ((TONE_MID - TONE_LOW) * (x - LOG_LOW)) / (LOG_MID - LOG_LOW))
  }
  return clamp01(TONE_MID + ((TONE_HIGH - TONE_MID) * (x - LOG_MID)) / (LOG_HIGH - LOG_MID))
}

export function drawStar(
  fb: Framebuffer,
  sx: number,
  sy: number,
  radiusPx: number,
  mass: number,
  realTime: number,
): void {
  const core = Math.max(1, radiusPx)
  rampCircle(fb, sx, sy, core, RAMP.star, starTone(mass))
  emitDisc(
    fb,
    sx,
    sy,
    HALO_BASE + HALO_PER_PIXEL * core,
    C.starYellow,
    HALO_MASS_BASE + HALO_MASS_GAIN * Math.log10(Math.max(mass, 1)),
  )
  if (Math.sin(realTime * TWINKLE_RATE + mass) > TWINKLE_THRESHOLD) {
    drawTwinkle(fb, sx, sy, TWINKLE_ARM + core)
  }
}

function drawTwinkle(fb: Framebuffer, sx: number, sy: number, arm: number): void {
  const cx = Math.round(sx)
  const cy = Math.round(sy)
  for (let k = -arm; k <= arm; k++) {
    fb.set(cx + k, cy, C.white)
    fb.set(cx, cy + k, C.white)
  }
}
