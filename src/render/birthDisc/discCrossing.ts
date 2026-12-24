import { bayer } from '../dither'
import type { Framebuffer } from '../framebuffer'
import { C } from '../palette'
import { BACKCOLD, BACKLIT, BAND, BAND_INK, STAR_EDGE, STAR_GLOW_LEFT, STAR_PLATES, STAR_REACH, STAR_TAKEN, THROUGH_REACH } from './disc.constants'
import { NOTHING, TINT_COLD, type DiscPicture, type DiscShape } from './discPicture'
import { over } from './discStage'

/* The star a disc passes before, in px. */
export interface StarBehind {
  x: number
  y: number
  r: number
}

/* How far from the middle of the star behind it, in the star's radii, a disc shows none of its plates against the light, but one dark band: all the way for a small star, less and less for a larger one. */
export function plainWithin(star: StarBehind): number {
  return (1 - over(STAR_PLATES, star.r)) * STAR_REACH
}

function dim(fb: Framebuffer, o: number): void {
  fb.emissive[o * 3] *= STAR_GLOW_LEFT
  fb.emissive[o * 3 + 1] *= STAR_GLOW_LEFT
  fb.emissive[o * 3 + 2] *= STAR_GLOW_LEFT
}

/* A pixel of the disc with the star behind it: its ink, the one the star's light gives it, or what was there. */
export function backlit(fb: Framebuffer, star: StarBehind, plain: number, x: number, y: number, pic: DiscPicture, at: number, ink: number, power: number): number {
  const away = Math.hypot(x + 0.5 - star.x, y + 0.5 - star.y) / star.r
  if (away >= STAR_REACH) {
    return ink
  }
  const o = y * fb.width + x
  if (away < plain) {
    return away < STAR_EDGE ? fb.pixels[o] : ink
  }
  const d = pic.dust[at] / 255
  const px = pic.x0 + (at % pic.w)
  const k = bayer(px, pic.y0 + Math.floor(at / pic.w))
  if (away < STAR_EDGE) {
    if (d * STAR_TAKEN <= k) {
      return fb.pixels[o]
    }
    dim(fb, o)
    return BACKLIT[Math.min(3, Math.max(0, Math.floor((1 - d) * 4 + k)))]
  }
  const through = Math.exp((1 - away) / THROUGH_REACH) * d * (1.5 - d) * 1.9
  if (through <= d * power) {
    return pic.ink[at] === NOTHING ? ink : pic.ink[at]
  }
  const step = Math.floor(through * 6 + 1 - k) - 1
  return step < 0 ? C.abyss : (away < 1.5 + 0.8 * k || pic.tint[at] !== TINT_COLD ? BACKLIT : BACKCOLD)[Math.min(5, step)]
}

/* A star too small to show plates on wears one clean dark band: the part of the disc that passes nearest its middle, bent as the disc is, thinner while the disc fades. Of the disc's halves only the asked one is laid. */
export function layBand(fb: Framebuffer, cx: number, cy: number, { inner, outer, flat, lean }: DiscShape, star: StarBehind, plain: number, alpha: number, near: boolean): void {
  const c = Math.cos(lean)
  const s = Math.sin(lean)
  const farOf = (dx: number, dy: number): number => Math.hypot(dx * c + dy * s, (dy * c - dx * s) / flat)
  const wide = Math.max(BAND.leastPx, star.r * BAND.half) * alpha
  const middle = Math.min(outer, Math.max(inner, farOf(star.x - cx, star.y - cy)))
  const reach = star.r * Math.min(STAR_EDGE, plain)
  const top = Math.max(0, Math.floor(star.y - reach))
  const bottom = Math.min(fb.height - 1, Math.ceil(star.y + reach))
  const left = Math.max(0, Math.floor(star.x - reach))
  const right = Math.min(fb.width - 1, Math.ceil(star.x + reach))
  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const b = (dy * c - dx * s) / flat
      if (b < 0 !== near || Math.hypot(x + 0.5 - star.x, y + 0.5 - star.y) >= reach) {
        continue
      }
      const far = farOf(dx, dy)
      if (far < inner || far > outer) {
        continue
      }
      /* How fast the way out from the middle runs here for every pixel of the screen. */
      const pace = Math.hypot(dx * c + dy * s, b / flat) / far
      if (Math.abs(far - middle) < wide * pace) {
        const o = y * fb.width + x
        fb.pixels[o] = BAND_INK
        dim(fb, o)
      }
    }
  }
}
