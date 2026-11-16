import type { Framebuffer } from './framebuffer'
import { C, RAMP } from './palette'
import { emitDisc, rampCircle } from './raster'

const TONE_MASSES = [1, 3, 12, 40, 150]
const TONE_VALUES = [0, 0.3, 0.55, 0.8, 1]
const TONE_LOG_MASSES = TONE_MASSES.map((mass) => Math.log10(mass))
const HALO_BASE = 4
const HALO_PER_PIXEL = 3
const HALO_MASS_GAIN = 0.4
const HALO_MASS_BASE = 0.3
const TWINKLE_RATE = 2 * Math.PI
const TWINKLE_THRESHOLD = 0.97
const TWINKLE_ARM = 2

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
    HALO_MASS_BASE + HALO_MASS_GAIN * Math.log10(1 + mass),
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
