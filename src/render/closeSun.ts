import type { CloseStar } from './closeStar'
import { DWARF_SURFACE_PX, COVER_SPOT, COVER_STEPS, SURFACE_FROM } from './closeStar.constants'
import { dwarfSurfaceLook, starSurfaceLook } from './closeStarLook'
import { whiteDwarfTempK } from './closeRemnant'
import type { Framebuffer } from './framebuffer'
import { drawGiant, drawStar, drawWhiteDwarf } from './stars'
import { drawnGiantRadius, drawnRadius, gatheredOf, onScreen } from './starSize'
import { starMarks } from './rare/markBook'
import { drawMarksOver, drawMarksUnder, litThrough, placeAt } from './rare/starMarks'
import { starTime } from './starTime'

/* One sun of a close-up: the picture the map has of it, over which its surface comes in as it grows and as its surface is made, so it never changes at once. */
export interface Sun {
  id: number
  mass: number
  age: number
  giant: boolean
  dwarf: boolean
  omega: number
  x: number
  y: number
  r: number
  /* Its radius at Z0. */
  base: number
}

/* The share of its surface over the picture the map has of it, `grow` times its size there. */
export const surfaceShare = (grow: number): number => eased(SURFACE_FROM, grow)

function eased([from, to]: readonly [number, number], v: number): number {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/* `light` is the share of its light that a swarm's plates let out: 1 without one. */
export function drawSun(fb: Framebuffer, star: CloseStar, sun: Sun, phase: number, realTime: number, light: number): void {
  const { id, mass, age, x, y, base } = sun
  const r = sun.dwarf ? sun.r : onScreen(sun.r, sun.giant)
  const grow = sun.r / base
  /* Inside a swarm's plates a star shows none of what it wears. */
  const marks = sun.dwarf || light < 1 ? undefined : starMarks.of(id)
  const glow = light * litThrough(id, marks, realTime)
  const look = sun.dwarf ? dwarfSurfaceLook(id, whiteDwarfTempK(age)) : starSurfaceLook({ ...sun, carbon: marks !== undefined && marks.soot > 0.5 })
  /* The map draws its own size rounded, and so does this until the surface has come in. */
  const core = sun.giant ? drawnGiantRadius(base) : drawnRadius(base)
  const share = star.step(look) * (sun.dwarf ? eased(DWARF_SURFACE_PX, r) : surfaceShare(grow))
  drawMarksUnder(fb, placeAt(x, y, r, id), marks, mass, sun.giant, realTime)
  if (share < 1) {
    if (sun.dwarf) {
      drawWhiteDwarf(fb, x, y, age, grow)
    } else if (sun.giant) {
      drawGiant(fb, x, y, core, realTime, id, 1, r / core, glow * (1 - share), marks)
    } else {
      drawStar(fb, x, y, core, mass, realTime, id, 1, mass, r / core, 1 - share, 0, glow, { gathered: gatheredOf(age), rays: 1, spotted: look.spots >= COVER_STEPS ? 2 : look.spots >= COVER_SPOT ? 1 : 0, marks })
    }
  }
  if (share > 0) {
    star.draw(fb, x, y, r, look, { phase, time: starTime(realTime), glow, share })
  }
  drawMarksOver(fb, placeAt(x, y, r, id), marks, realTime)
}
