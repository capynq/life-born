import { hash32 } from '../sim/rng'
import { CloseHole, DEFAULT_AXIS } from './closeHole'
import { holeLadder, rungIndexFor } from './closeHoleLadder'
import { discTone } from './closeHoleShade'
import type { Framebuffer } from './framebuffer'
import { RAMP } from './palette'
import { copyPortrait, portraitFrame } from './portraitFrame'

const TILT = 0.45
const AXIS_KEYS = 20
const portraitHole = new CloseHole()
/* The portrait's ground (LB-127): a fixed field of faint stars per art pixel, bent by the hole as the close-up bends its sky. */
const STARS_PER_PIXEL = 0.012
const STAR_SEED = 0x686f6c65
const STAR_SHADES = [RAMP.space[2], RAMP.space[3], RAMP.space[3], RAMP.space[4], RAMP.space[5]] as const
/* The shadow radius in a frame of 48 art pixels: a hole whose light reaches farther out is drawn smaller, so that it fits. */
const RADIUS = { quiet: 7.4, lit: 4.7, far: 4 }

/* What the card draws of a hole, from the page's own facts. */
export interface HolePicture {
  lambda: number
  jet: number
  torn: number
  tornAngle: number
  /* Its spin axis on the screen; a picture of no hole in particular leaves it out. */
  axis?: number
}

export function holePortraitRadius(p: HolePicture): number {
  const lit = RADIUS.quiet + (RADIUS.lit - RADIUS.quiet) * discTone(p.lambda).share
  return lit + (RADIUS.far - lit) * Math.max(p.jet, p.torn)
}

/* How a hole's portrait key follows it: the disc state, a half-decade of brightness and its jets and torn gas in tenths, so a card that stands still redraws on a real change and not on every wobble. */
export function holePictureKey(p: HolePicture): string {
  const feed = discTone(p.lambda).on ? `${p.lambda < 0 ? '-' : '+'}${Math.round(2 * Math.log10(Math.min(1, Math.abs(p.lambda))))}` : 'q'
  return `${feed}|${Math.round(p.jet * 10)}|${Math.round(p.torn * 10)}|${p.torn > 0 ? Math.round(p.tornAngle * AXIS_KEYS) : ''}|${Math.round((p.axis ?? 0) * AXIS_KEYS)}`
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

/* A hole's card portrait is the one hole renderer at the portrait's size, over a faint lensed sky. */
export function renderHolePortrait(px: Uint8ClampedArray, art: number, radiusPx: number, picture: HolePicture, time = 0): void {
  const fb = portraitFrame(art)
  const look = { cx: art / 2, cy: art / 2, shadowPx: radiusPx, ...picture, time, axis: picture.axis ?? DEFAULT_AXIS + TILT }
  portraitHole.view(look)
  plotSky(fb, art)
  if (discTone(picture.lambda).on) {
    holeLadder.ensure(rungIndexFor(radiusPx))
  }
  portraitHole.sky(fb, look)
  portraitHole.draw(fb, null, look)
  copyPortrait(fb, px)
}
