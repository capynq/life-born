import { clamp01, smoothstep } from './bangFx'
import { passingShare } from './blastLight'
import { BALL_COOLS_INSIDE, BALL_FIRST, BALL_INSIDE, BALL_NET_FROM_PX, BALL_SHARE, BALL_THINS, BEACON, FLASH_HOLD_S, FLASH_RISE_S, FLASH_S, FLASH_SHRINK_FROM_S, FLASH_WIDE, FLASH_WIDE_RISE_S, GLOW_INSIDE, GLOW_SHARE, GLOW_STRENGTH, POINT_PX, RAY_MIN_PX, RAY_SHARE, RAYS_GONE, RAYS_S, WIDE_LIGHT_PX } from './death.constants'
import { noise3 } from './deathNoise'
import { BALL, BALL_EMIT, BALL_REACH, BALL_SHRINK, BOIL, BOIL_RATE, DIAGONAL_SHARE, EMBER_COVER, RAY, RAYS } from './deathPaint.constants'
import { LAMP_STEP } from './deathCells'
import { drawNetBall } from './deathNetBall'
import { outgrown } from './deathShape'
import { BAYER4 } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { emitDisc } from './raster'

export interface FlashLook {
  /* 0 to 1: how white the ball is; it starts white and cools. */
  heat: number
  /* The share of its pixels that burn. */
  cover: number
  radius: number
  /* How much cooler it looks from inside, in steps of its ramp. */
  cooler: number
  rays: number
  rayShare: number
  glowRadius: number
  glow: number
}

const CROSS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
const DIAGONALS = [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const

function flashHeat(age: number): number {
  return age < 0 || age >= FLASH_S ? 0 : 1 - clamp01((age - FLASH_HOLD_S) / (FLASH_S - FLASH_HOLD_S))
}

/* The explosion at one age: a ball of fire that drives its shell out from the star, with rays and a light round it. `shellPx` is the cloud's radius now and `fullPx` when it is grown, both its size in space times the zoom. `gain` is its share of the light when many burn at once. The fire keeps its true size; its light, seen from far off, does not fall under that of a beacon while it is young. Where it would fill the view there is none of it: its light passes behind the bodies (blastLight.ts). */
export function flashLook(age: number, mass: number, shellPx: number, fullPx: number, halfDiagonal: number, gain: number): FlashLook {
  const heat = flashHeat(age)
  const rise = smoothstep(0, FLASH_RISE_S + FLASH_WIDE_RISE_S * smoothstep(FLASH_WIDE[0], FLASH_WIDE[1], fullPx / halfDiagonal), age)
  const radius = Math.max(Number.MIN_VALUE, shellPx * BALL_SHARE * (BALL_FIRST + (1 - BALL_FIRST) * rise) * (1 - BALL_SHRINK * Math.max(0, age - FLASH_SHRINK_FROM_S)))
  const inside = smoothstep(BALL_THINS[0], BALL_THINS[1], radius / halfDiagonal)
  const near = outgrown(fullPx, halfDiagonal)
  const here = 1 - passingShare(fullPx, halfDiagonal)
  const beacon = rise * (1 - smoothstep(BEACON.holdS, FLASH_S, age)) * smoothstep(BEACON.from[0], BEACON.from[1], fullPx) * (1 - smoothstep(BEACON.to[0], BEACON.to[1], fullPx))
  return {
    heat,
    cover: Math.min(1, heat * EMBER_COVER) * (1 - (1 - rise) * near) * (1 - (1 - BALL_INSIDE) * inside) * here,
    radius,
    cooler: BALL_COOLS_INSIDE * inside,
    rays: Math.max(RAY_SHARE * fullPx * rise * (1 - smoothstep(RAYS.fadeFrom, RAYS_S, age)), BEACON.raysPx * beacon) * (RAYS.light + mass / RAYS.perMass) * Math.sqrt(gain),
    rayShare: here * (1 - smoothstep(RAYS_GONE[0], RAYS_GONE[1], fullPx / halfDiagonal)),
    glowRadius: Math.max(POINT_PX, GLOW_SHARE * fullPx, BEACON.glowPx * beacon),
    glow: Math.max(GLOW_STRENGTH * heat * rise * (1 - (1 - GLOW_INSIDE) * near), BEACON.glow * beacon) * gain * here,
  }
}

function drawRays(fb: Framebuffer, cx: number, cy: number, from: number, length: number, share: number): void {
  const last = Math.min(length, fb.width + fb.height)
  for (let k = 0; k < last; k++) {
    if (share <= BAYER4[(k & 3) * 4 + ((k >> 2) & 3)]) {
      continue
    }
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
function drawBall(fb: Framebuffer, cx: number, cy: number, look: FlashLook, seed: number, time: number, gain: number): void {
  const { radius: r, heat, cover } = look
  const reach = Math.ceil(r * BALL_REACH)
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
      const wide = noise3((x / r) * BOIL.wide, (y / r) * BOIL.wide, time, seed >>> BOIL.wideSeed) - BOIL.middle
      const fine = noise3((x / r) * BOIL.fine, (y / r) * BOIL.fine, time, seed >>> BOIL.fineSeed) - BOIL.middle
      const t = Math.min(last, Math.max(0, BOIL.coolest + heat * BOIL.hottest * (1 - BOIL.limb * e * e) + (wide * BOIL.wideDepth + fine * BOIL.fineDepth) * (BOIL.calm + (1 - BOIL.calm) * e)))
      const step = Math.floor(t)
      fb.set(cx + x, cy + y, BALL[t - step > grid ? step + 1 : step])
      if (((x ^ y) & 1) === 0) {
        fb.emit(cx + x, cy + y, C.starYellow, BALL_EMIT * heat * gain)
      }
    }
  }
}

/* The same light as emitDisc's over a large disc, one pixel standing for sixteen: the bloom reads only their mean. */
function wideLight(fb: Framebuffer, cx: number, cy: number, r: number, index: number, strength: number): void {
  const middle = LAMP_STEP / 2
  for (let y = Math.max(0, cy - Math.ceil(r)) & -LAMP_STEP; y < Math.min(fb.height, cy + r); y += LAMP_STEP) {
    for (let x = Math.max(0, cx - Math.ceil(r)) & -LAMP_STEP; x < Math.min(fb.width, cx + r); x += LAMP_STEP) {
      const f = 1 - Math.hypot(x + middle - cx, y + middle - cy) / r
      if (f > 0) {
        fb.emit(x, y, index, LAMP_STEP * LAMP_STEP * strength * f * f)
      }
    }
  }
}

export function drawDeathFlash(fb: Framebuffer, cx: number, cy: number, look: FlashLook, seed: number, age: number, gain: number): void {
  if (look.heat <= 0 || (look.cover <= 0 && look.glow <= 0)) {
    return
  }
  if (look.glowRadius < WIDE_LIGHT_PX) {
    emitDisc(fb, cx, cy, look.glowRadius, C.starPale, look.glow)
  } else {
    wideLight(fb, cx, cy, look.glowRadius, C.starPale, look.glow)
  }
  if (look.radius >= BALL_NET_FROM_PX) {
    drawNetBall(fb, cx, cy, look, seed, age * BOIL_RATE, gain)
  } else {
    drawBall(fb, cx, cy, look, seed, age * BOIL_RATE, gain)
  }
  if (look.rays >= RAY_MIN_PX && look.rayShare > 0) {
    drawRays(fb, cx, cy, Math.round(look.radius) + 1, look.rays, look.rayShare)
  }
}
