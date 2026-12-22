import { clamp01, smoothstep } from './bangFx'
import {
  FLASH_BASE_PX,
  FLASH_CAP_PX,
  FLASH_FULL_PX,
  FLASH_GROW_S,
  FLASH_HOLD_S,
  FLASH_MASS,
  FLASH_MASS_PX,
  FLASH_PER_ZOOM,
  FLASH_RISE_S,
  FLASH_S,
  FLASH_SHELL_SHARE,
  FLASH_SHRINK_FROM_S,
  GLOW_CAP_PX,
  GLOW_MIN_PX,
  GLOW_PX,
  GLOW_STRENGTH,
  RAY_MIN_PX,
  RAY_PX,
  RAYS_S,
} from './death.constants'
import { noise3 } from './deathNoise'
import { BALL, BALL_EMIT, BALL_REACH, BOIL, BOIL_RATE, DIAGONAL_SHARE, EMBER_COVER, RAY, RAYS, SWELL } from './deathPaint.constants'
import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { emitDisc } from './raster'

interface FlashLook {
  /* 0 to 1: how white the ball is; it starts white and cools. */
  heat: number
  radius: number
  rays: number
  glowRadius: number
  glow: number
}

const CROSS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
const DIAGONALS = [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const

function flashHeat(age: number): number {
  return age < 0 || age >= FLASH_S ? 0 : 1 - clamp01((age - FLASH_HOLD_S) / (FLASH_S - FLASH_HOLD_S))
}

/* The explosion at one age: a bright star with rays that swells into a ball, held to a size that reads on the map and never fills the view close up. `gain` is its share of the light when many burn at once. */
export function flashLook(age: number, mass: number, zoom: number, shellPx: number, gain: number): FlashLook {
  const heat = flashHeat(age)
  const rise = smoothstep(0, FLASH_RISE_S, age)
  const full = FLASH_FULL_PX + FLASH_MASS_PX * clamp01(mass / FLASH_MASS)
  const mapPx = Math.min(full, FLASH_BASE_PX + FLASH_PER_ZOOM * zoom)
  const grown = mapPx * (SWELL.from + SWELL.by * clamp01(age / FLASH_GROW_S))
  const shrink = 1 - SWELL.shrink * Math.max(0, age - FLASH_SHRINK_FROM_S)
  const radius = Math.max(2, Math.min(FLASH_CAP_PX, Math.max(grown, shellPx * FLASH_SHELL_SHARE)) * shrink * (SWELL.first + (1 - SWELL.first) * rise))
  const scale = Math.max(1, radius / full) * (mapPx / full)
  const rays = RAY_PX * Math.max(RAYS.minScale, scale) * (RAYS.light + mass / RAYS.perMass) * rise * (1 - smoothstep(RAYS.fadeFrom, RAYS_S, age)) * Math.sqrt(gain)
  return { heat, radius, rays, glowRadius: Math.min(GLOW_CAP_PX, Math.max(GLOW_MIN_PX, GLOW_PX * scale)), glow: GLOW_STRENGTH * heat * rise * gain }
}

function drawRays(fb: Framebuffer, cx: number, cy: number, from: number, length: number): void {
  for (let k = 0; k < length; k++) {
    const colour = RAY[Math.min(RAY.length - 1, Math.floor((k / length) * RAY.length))]
    for (const [a, b] of CROSS) {
      fb.set(cx + a * (from + k), cy + b * (from + k), colour)
    }
    if (k < length * DIAGONAL_SHARE) {
      const at = Math.round(from * RAYS.diagonalFrom + k)
      const faint = RAY[Math.min(RAY.length - 1, Math.floor((k / length) * 2 * RAY.length))]
      for (const [a, b] of DIAGONALS) {
        fb.set(cx + a * at, cy + b * at, faint)
      }
    }
  }
}

/* The fireball boils, white in the middle and torn at its edge, cools from the outside in and at the end thins away pixel by pixel. */
function drawBall(fb: Framebuffer, cx: number, cy: number, r: number, heat: number, seed: number, time: number, gain: number): void {
  const reach = Math.ceil(r * BALL_REACH)
  const cover = heat * EMBER_COVER
  const last = BALL.length - 1.001
  for (let y = Math.max(-reach, -cy); y <= Math.min(reach, fb.height - 1 - cy); y++) {
    for (let x = Math.max(-reach, -cx); x <= Math.min(reach, fb.width - 1 - cx); x++) {
      const q = Math.sqrt(x * x + y * y) / r
      const grid = BAYER4[(y & 3) * 4 + (x & 3)]
      if (q > BALL_REACH || cover < grid) {
        continue
      }
      const inv = q > 0 ? BOIL.edgeScale / (q * r) : 0
      const e = q / (1 + BOIL.torn * (noise3(x * inv, y * inv, time * BOIL.edgeRate, seed) - BOIL.tornAt))
      if (e > 1 || (e > BOIL.frayFrom && (1 - e) * BOIL.fray < grid)) {
        continue
      }
      const wide = noise3((x / r) * BOIL.wide, (y / r) * BOIL.wide, time, seed >>> 3) - 0.5
      const fine = noise3((x / r) * BOIL.fine, (y / r) * BOIL.fine, time, seed >>> 7) - 0.5
      const t = Math.min(last, Math.max(0, BOIL.coolest + heat * BOIL.hottest * (1 - BOIL.limb * e * e) + (wide * BOIL.wideDepth + fine * BOIL.fineDepth) * (BOIL.calm + (1 - BOIL.calm) * e)))
      const step = Math.floor(t)
      fb.set(cx + x, cy + y, BALL[t - step > grid ? step + 1 : step])
      if (((x ^ y) & 1) === 0) {
        fb.emit(cx + x, cy + y, C.starYellow, BALL_EMIT * heat * gain)
      }
    }
  }
}

export function drawDeathFlash(fb: Framebuffer, cx: number, cy: number, look: FlashLook, seed: number, age: number, gain: number): void {
  if (look.heat <= 0) {
    return
  }
  emitDisc(fb, cx, cy, look.glowRadius, C.starPale, look.glow)
  drawBall(fb, cx, cy, look.radius, look.heat, seed, age * BOIL_RATE, gain)
  if (look.rays >= RAY_MIN_PX) {
    drawRays(fb, cx, cy, Math.round(look.radius) + 1, look.rays)
  }
}
