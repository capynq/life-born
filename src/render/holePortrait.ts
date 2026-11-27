import { hash32 } from '../sim/rng'
import { CloseHole, DEFAULT_AXIS } from './closeHole'
import { holeLadder, rungIndexFor } from './closeHoleLadder'
import { discTone, HOT_RAMP } from './closeHoleShade'
import { Framebuffer } from './framebuffer'
import { C, PALETTE_RGB, RAMP } from './palette'

const NONE = 255
const TILT = 0.45
const portraitHole = new CloseHole()
const frames = new Map<number, Framebuffer>()
const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
/* The portrait's ground (LB-127): a fixed field of faint stars per art pixel, bent by the hole as the close-up bends its sky, so the shadow and its Einstein arcs read on the card without the close-up's bloom. */
const STARS_PER_PIXEL = 0.022
const STAR_SEED = 0x686f6c65
const STAR_SHADES = [RAMP.space[2], RAMP.space[3], RAMP.space[3], RAMP.space[4], RAMP.space[5], RAMP.space[6]] as const
/* The photon ring drawn whole, in the warm ramp, with a dithered glow a few pixels out: the close-up's haze, which the card has no bloom for. */
const RING_STEP = 3
const GLOW_PX = 4
const GLOW_PER_RADIUS = 0.35
const GLOW_DENSITY = 0.8

/* How a hole's portrait key follows its feeding: the disc state and a half-decade of brightness, so the card redraws on a real change and not on every wobble. */
export function holeFeedBucket(lambda: number): string {
  const tone = discTone(lambda)
  return tone.on ? `${lambda < 0 ? '-' : '+'}${Math.round(2 * Math.log10(Math.min(1, Math.abs(lambda))))}` : 'q'
}

function plotSky(fb: Framebuffer, art: number): void {
  const count = Math.round(art * art * STARS_PER_PIXEL)
  for (let n = 0; n < count; n++) {
    const h = hash32(STAR_SEED, n)
    const x = ((h & 0xffff) / 0x10000) * art
    const y = ((h >>> 16) / 0x10000) * art
    portraitHole.plotStar(fb, x, y, STAR_SHADES[hash32(h, 7) % STAR_SHADES.length])
  }
}

const SKY = new Set<number>([NONE, ...RAMP.space.filter((index) => index !== C.void)])

/* The ring at the shadow's edge in full, where the hole renderer left a gap, and its glow: dithered, fading over a third of the radius (at most GLOW_PX), so a small frame's hole keeps its shape. Only sky pixels change; the disc and the shadow stay as drawn. */
function ringAndGlow(fb: Framebuffer, art: number, radiusPx: number): void {
  const c = art / 2
  const glow = Math.min(GLOW_PX, GLOW_PER_RADIUS * radiusPx)
  for (let y = 0; y < art; y++) {
    for (let x = 0; x < art; x++) {
      const o = y * art + x
      if (!SKY.has(fb.pixels[o])) {
        continue
      }
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c) - radiusPx
      const thr = (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16
      if (d >= -0.5 && d < 0.5) {
        fb.pixels[o] = HOT_RAMP[thr < 0.5 ? RING_STEP : RING_STEP - 1]
      } else if (d >= 0.5 && d < glow && thr < GLOW_DENSITY * (1 - d / glow) ** 1.5) {
        fb.pixels[o] = HOT_RAMP[d < 1.5 ? 1 : 0]
      }
    }
  }
}

/* A hole's card portrait is the one hole renderer at the portrait's size: shadow, photon ring and the lensed disc for its feeding, over a faint lensed sky, with the ring drawn whole and a dim glow. */
export function renderHolePortrait(px: Uint8ClampedArray, art: number, radiusPx: number, lambda: number): void {
  let fb = frames.get(art)
  if (fb === undefined) {
    fb = new Framebuffer(art, art)
    frames.set(art, fb)
  }
  fb.clear(NONE)
  const look = { cx: art / 2, cy: art / 2, shadowPx: radiusPx, lambda, time: 0, axis: DEFAULT_AXIS + TILT }
  portraitHole.view(look)
  plotSky(fb, art)
  if (discTone(lambda).on) {
    holeLadder.ensure(rungIndexFor(radiusPx))
  }
  portraitHole.draw(fb, null, look)
  ringAndGlow(fb, art, radiusPx)
  for (let k = 0; k < art * art; k++) {
    const index = fb.pixels[k]
    if (index !== NONE) {
      px[k * 4] = PALETTE_RGB[index * 3]
      px[k * 4 + 1] = PALETTE_RGB[index * 3 + 1]
      px[k * 4 + 2] = PALETTE_RGB[index * 3 + 2]
      px[k * 4 + 3] = 255
    }
  }
}
