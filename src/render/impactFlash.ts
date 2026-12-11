import { bayer } from './dither'
import type { Framebuffer } from './framebuffer'
import { C } from './palette'
import { put } from './planetPrimitives'
import { emitDisc } from './raster'

/* Where a landing shows on the globe of the planet it struck (LB-129 P3): (x, y) is the point in the planet's face coordinates, the unit disc in screen axes with the centre at 0 (the side the comet came from, at 0.6 of the radius), `phase` the afterglow from 0 at the landing to 1 at its end, `tier` 3 or 4, `planetIndex` the planet it struck. */
export interface ImpactMark {
  x: number
  y: number
  phase: number
  tier: number
  planetIndex: number
}

const FLASH_FACE = 0.6
const HOT_PHASE = 0.08
const HOT_SHARE = 0.07
const HOT_MIN_PX = 1.5
const HOT_GLOW = 1.4
const RING_FROM = 0.05
const RING_SHARE = 0.32
const RING_MIN_PX = 3
const RING_WIDTH = 0.22
const SMUDGE_SHARE = 0.7
const SMUDGE_ALPHA = 0.75
const SMUDGE_FADE_FROM = 0.7
const GIANT_GROW = 1.6
const RING_RAMP = [C.white, C.starPale, C.peach, C.ember, C.rust, C.maroon] as const
const SMUDGE_CORE = C.crust
const SMUDGE_EDGE = C.maroon

/* The face coordinates of the point on a planet facing a comet that comes from the unit direction (inX, inY). */
export function impactFaceOf(inX: number, inY: number): { x: number; y: number } {
  return { x: inX * FLASH_FACE, y: inY * FLASH_FACE }
}

const ease = (t: number): number => 1 - (1 - t) * (1 - t)

/* The impact on a globe of radius `radiusPx` centred at (cx, cy), all of it clipped to the globe and squashed along the globe's radius as the ground there is foreshortened: a white-hot point on the landing frames, then a ring that spreads and cools from white to dark red, round a dark ejecta smudge that thins out at the end of the afterglow, where the gradual change of the world (LB-125) carries on. A giant (tier 4) is GIANT_GROW times the size. */
export function drawImpactFlash(fb: Framebuffer, cx: number, cy: number, radiusPx: number, mark: ImpactMark): void {
  const phase = mark.phase
  if (phase >= 1 || radiusPx <= 0) {
    return
  }
  const grow = mark.tier >= 4 ? GIANT_GROW : 1
  const px = cx + mark.x * radiusPx
  const py = cy + mark.y * radiusPx
  const out = Math.hypot(mark.x, mark.y)
  const ux = out === 0 ? 1 : mark.x / out
  const uy = out === 0 ? 0 : mark.y / out
  const squash = Math.sqrt(Math.max(0.15, 1 - out * out))
  const t = phase <= RING_FROM ? 0 : ease((phase - RING_FROM) / (1 - RING_FROM))
  const ring = Math.max(RING_MIN_PX, radiusPx * RING_SHARE * grow) * (0.15 + 0.85 * t)
  const width = Math.max(1, ring * RING_WIDTH)
  const smudge = ring * SMUDGE_SHARE
  const fade = phase < SMUDGE_FADE_FROM ? 1 : 1 - (phase - SMUDGE_FADE_FROM) / (1 - SMUDGE_FADE_FROM)
  const reach = Math.ceil(ring + width) + 1
  const ccx = Math.round(px)
  const ccy = Math.round(py)
  const r2 = radiusPx * radiusPx
  const cool = Math.min(RING_RAMP.length - 1.001, phase * (RING_RAMP.length - 0.5))
  for (let y = ccy - reach; y <= ccy + reach; y++) {
    for (let x = ccx - reach; x <= ccx + reach; x++) {
      const gx = x + 0.5 - cx
      const gy = y + 0.5 - cy
      if (gx * gx + gy * gy > r2) {
        continue
      }
      const dx = x + 0.5 - px
      const dy = y + 0.5 - py
      const along = (dx * ux + dy * uy) / squash
      const across = -dx * uy + dy * ux
      const d = Math.hypot(along, across)
      if (d < smudge && phase > RING_FROM) {
        const level = SMUDGE_ALPHA * fade * (1 - (d / smudge) * (d / smudge))
        if (level > bayer(x, y)) {
          fb.set(x, y, d < smudge * 0.45 ? SMUDGE_CORE : SMUDGE_EDGE)
        }
      }
      const band = Math.abs(d - ring) / width
      if (band < 1) {
        const strength = (1 - band) * (1 - phase)
        const i = Math.floor(cool + band)
        put(fb, x, y, RING_RAMP[Math.min(RING_RAMP.length - 1, i)], Math.min(1, strength * 1.6))
      }
    }
  }
  const hot = Math.max(HOT_MIN_PX, radiusPx * HOT_SHARE * grow)
  if (phase < HOT_PHASE) {
    const k = 1 - phase / HOT_PHASE
    emitDisc(fb, px, py, hot * 4, C.starPale, HOT_GLOW * k * grow)
    for (let y = ccy - Math.ceil(hot); y <= ccy + Math.ceil(hot); y++) {
      for (let x = ccx - Math.ceil(hot); x <= ccx + Math.ceil(hot); x++) {
        if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= hot) {
          fb.set(x, y, C.white)
        }
      }
    }
  } else {
    const glow = 1 - phase
    put(fb, ccx, ccy, glow > 0.6 ? C.lavaBright : glow > 0.3 ? C.lava : C.crust, Math.min(1, glow * 1.5))
    emitDisc(fb, px, py, hot * 2, C.lava, 0.5 * glow * glow * grow)
  }
}
