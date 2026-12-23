import { drawDiscHalf } from '../render/closeDisc'
import type { DiscPhase } from '../render/closeSelfTypes'
import { drawStillStar } from '../render/closeStar'
import type { StarSurfaceLook } from '../render/closeStarLook'
import { Framebuffer } from '../render/framebuffer'
import { drawRogue, type RogueKind } from '../render/smallBodies'
import { ROGUE_LOOKS } from '../render/star.constants'
import { drawGiant, drawStar } from '../render/stars'
import { stillMoment } from '../render/starTime'
import { CLEAR, lay } from './portraitPaint'
import { LOST_LIGHT, SURFACE_FROM_PX } from './starFace.constants'

/* A star on a card: the surface its close-up shows, or, in a picture too small for one, the ball the map draws. */


export interface StarFace {
  surface: StarSurfaceLook
  mass: number
  disc: DiscPhase | null
  /* How far it has gathered, 0 to 1 (starSize.ts). */
  gathered: number
}

let sheet: Framebuffer | null = null

function paint(px: Uint8ClampedArray, art: number, draw: (fb: Framebuffer) => void): void {
  sheet = sheet === null || sheet.width !== art ? new Framebuffer(art, art) : sheet
  sheet.pixels.fill(CLEAR)
  draw(sheet)
  lay(sheet, px)
}

export function paintStar(face: StarFace, px: Uint8ClampedArray, art: number, cx: number, cy: number, r: number): void {
  const { surface, mass, disc, gathered } = face
  paint(px, art, (fb) => {
    if (disc !== null) {
      drawDiscHalf(fb, cx, cy, r, disc, false, 0)
    }
    if (r >= SURFACE_FROM_PX || surface.kind.startsWith('dwarf')) {
      drawStillStar(fb, cx, cy, r, surface)
    } else if (surface.kind === 'giant') {
      drawGiant(fb, cx, cy, r, stillMoment(), surface.seed)
    } else {
      drawStar(fb, cx, cy, r, mass, stillMoment(), surface.seed, 1, mass, 1, 1, 0, 1, { gathered, rays: 1, spotted: 0 })
    }
    if (disc !== null) {
      drawDiscHalf(fb, cx, cy, r, disc, true, 0)
    }
  })
}

export function paintLostWorld(kind: RogueKind, px: Uint8ClampedArray, art: number, r: number): void {
  paint(px, art, (fb) => drawRogue(fb, art / 2, art / 2, kind, r / ROGUE_LOOKS[kind].px, LOST_LIGHT))
}
