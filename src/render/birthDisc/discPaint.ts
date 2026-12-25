import { bayer } from '../dither'
import type { Framebuffer } from '../framebuffer'
import { emitDisc } from '../raster'
import { GLOW, GLOW_INK, GLOW_REACH, STAR_REACH } from './disc.constants'
import { backlit, layBand, plainWithin, type StarBehind } from './discCrossing'
import { NOTHING, type DiscPicture, type DiscShape } from './discPicture'
import { shadePicture } from './discShadow'
import { turnedAt } from './turning'

export type DiscHalf = 'far' | 'near'

/* What lies round a disc in the frame it is laid into. */
export interface DiscScene {
  light: { x: number; y: number }
  power: number
  /* The share of its pixels let through. */
  alpha: number
  /* How far its star's light has given way to its own glow, laid under it: 0 for one beside its star. */
  turned: number
  /* Lit by the one it goes round alone: no star's shadow on it. */
  own: boolean
  star: StarBehind | null
}

/* The columns [first, last) of row `j` that belong to a half of the disc. */
function spanOf(out: { first: number; last: number }, pic: DiscPicture, j: number, near: boolean, c: number, s: number): void {
  const dy = pic.y0 + j + 0.5
  const from = pic.from[j]
  const to = pic.to[j]
  const right = s === 0 ? 0 : Math.min(to, Math.max(from, Math.ceil((dy * c) / s - 0.5) - pic.x0))
  if (s === 0) {
    out.first = dy < 0 === near ? from : to
    out.last = to
  } else if (s > 0 === near) {
    out.first = right
    out.last = to
  } else {
    out.first = from
    out.last = right
  }
}

const span = { first: 0, last: 0 }

/* Lays one half of a painted disc round the pixel (cx, cy). The shadow of the one it goes round falls across it away from the star; where the star itself is behind it, a thick place takes its light away and a thin one glows. */
export function layDisc(fb: Framebuffer, cx: number, cy: number, pic: DiscPicture, shape: DiscShape, scene: DiscScene, half: DiscHalf): void {
  const { alpha, star, own, turned } = scene
  if (alpha <= 0 || pic.w === 0) {
    return
  }
  if (!own) {
    shadePicture(pic, shape, scene.light, scene.power)
  }
  const inks = own ? pic.ink : pic.lit
  const near = half === 'near'
  const c = Math.cos(shape.lean)
  const s = Math.sin(shape.lean)
  const ox = cx + pic.x0
  const oy = cy + pic.y0
  const last = Math.min(pic.h, fb.height - oy)
  const behind = star !== null && Math.hypot(star.x - cx, star.y - cy) < shape.outer + star.r * STAR_REACH ? star : null
  const plain = behind === null ? 0 : plainWithin(behind)
  const { pixels } = fb
  const bare = alpha >= 1 && behind === null && turned <= 0
  for (let j = Math.max(0, -oy); j < last; j++) {
    spanOf(span, pic, j, near, c, s)
    const from = Math.max(span.first, -ox)
    const to = Math.min(span.last, fb.width - ox)
    const row = (oy + j) * fb.width + ox
    const at = j * pic.w
    if (bare) {
      for (let i = from; i < to; i++) {
        const ink = inks[at + i]
        if (ink !== NOTHING) {
          pixels[row + i] = ink
        }
      }
      continue
    }
    for (let i = from; i < to; i++) {
      const ink = inks[at + i]
      if (ink !== NOTHING && (alpha >= 1 || alpha > bayer(ox + i, oy + j)) && (turned <= 0 || turnedAt(ink, ox + i, oy + j) >= turned)) {
        fb.pixels[row + i] = behind === null ? ink : backlit(fb, behind, plain, ox + i, oy + j, pic, at + i, ink, scene.power)
      }
    }
  }
  if (behind !== null && plain > 0) {
    layBand(fb, cx, cy, shape, behind, plain, alpha, near)
  }
}

/* The warmth of the dust nearest a newborn giant. */
export function glowDisc(fb: Framebuffer, cx: number, cy: number, { inner, outer }: DiscShape, strength: number): void {
  if (strength > 0) {
    emitDisc(fb, cx, cy, inner + (outer - inner) * GLOW_REACH, GLOW_INK, GLOW * strength)
  }
}
