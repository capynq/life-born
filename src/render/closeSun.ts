import type { CloseStar } from './closeStar'
import { DWARF_SURFACE_PX, COVER_SPOT, COVER_STEPS, SURFACE_FROM } from './closeStar.constants'
import { dwarfSurfaceLook, starSurfaceLook } from './closeStarLook'
import { whiteDwarfTempK } from './closeRemnant'
import type { Framebuffer } from './framebuffer'
import { drawGiant, drawStar, drawWhiteDwarf } from './stars'
import { drawnGiantRadius, drawnRadius, gatheredOf, onScreen } from './starSize'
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

function eased([from, to]: readonly [number, number], v: number): number {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)))
  return t * t * (3 - 2 * t)
}

/* `glow` is the share of its light that a swarm's plates let out: 1 without one. */
export function drawSun(fb: Framebuffer, star: CloseStar, sun: Sun, phase: number, realTime: number, glow: number): void {
  const { id, mass, age, x, y, base } = sun
  const r = sun.dwarf ? sun.r : onScreen(sun.r, sun.giant)
  const grow = sun.r / base
  const look = sun.dwarf ? dwarfSurfaceLook(id, whiteDwarfTempK(age)) : starSurfaceLook(sun)
  /* The map draws its own size rounded, and so does this until the surface has come in. */
  const core = sun.giant ? drawnGiantRadius(base) : drawnRadius(base)
  const share = star.step(look) * (sun.dwarf ? eased(DWARF_SURFACE_PX, r) : eased(SURFACE_FROM, grow))
  if (share < 1) {
    if (sun.dwarf) {
      drawWhiteDwarf(fb, x, y, age, grow)
    } else if (sun.giant) {
      drawGiant(fb, x, y, core, realTime, id, 1, r / core, glow * (1 - share))
    } else {
      drawStar(fb, x, y, core, mass, realTime, id, 1, mass, r / core, 1 - share, 0, glow, { gathered: gatheredOf(age), rays: 1, spotted: look.spots >= COVER_STEPS ? 2 : look.spots >= COVER_SPOT ? 1 : 0 })
    }
  }
  if (share > 0) {
    star.draw(fb, x, y, r, look, { phase, time: starTime(realTime), glow, share })
  }
}
