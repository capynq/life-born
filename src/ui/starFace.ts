import { DiscStill } from '../render/birthDisc/discStill'
import { loneDiscOf, type LoneDisc } from '../render/birthDisc/loneBook'
import { drawDiscHalf } from '../render/closeDisc'
import type { DiscPhase } from '../render/closeSelfTypes'
import { drawStillStar } from '../render/closeStar'
import type { StarSurfaceLook } from '../render/closeStarLook'
import { Framebuffer } from '../render/framebuffer'
import { drawRogue, type RogueKind } from '../render/smallBodies'
import { drawGiant, drawStar } from '../render/stars'
import { stillMoment } from '../render/starTime'
import type { StarMarks } from '../render/rare/markBook'
import type { Partner } from '../render/rare/sootShells'
import { isSwollen } from '../render/closeStar.constants'
import { paintMarked, paintSoot } from './markedStar'
import { CLEAR, lay } from './portraitPaint'
import { LOST_LIGHT, SURFACE_FROM_PX } from './starFace.constants'

/* A star on a card: the surface its close-up shows, or, in a picture too small for one, the ball the map draws. */

export interface StarFace {
  surface: StarSurfaceLook
  mass: number
  disc: DiscPhase | null
  /* How far it has gathered, 0 to 1 (starSize.ts). */
  gathered: number
  marks?: StarMarks | undefined
  /* The disc a brown dwarf alone in the dark still wears (loneBook.ts). */
  lone?: LoneDisc | null
  /* A half of two that share a skin, whose heat is not that of its own mass. */
  shared?: boolean
}

const still = new DiscStill()

/* The disc of the star `id` on its card: only a brown dwarf has one. */
export function loneOf(id: number, surface: StarSurfaceLook): LoneDisc | null {
  return surface.kind === 'brown' ? loneDiscOf(id) : null
}

let sheet: Framebuffer | null = null

/* Draws with the map's own painters into a card's picture. */
export function paintArt(px: Uint8ClampedArray, art: number, draw: (fb: Framebuffer) => void): void {
  sheet = sheet === null || sheet.width !== art ? new Framebuffer(art, art) : sheet
  sheet.pixels.fill(CLEAR)
  draw(sheet)
  lay(sheet, px)
}

export function paintStar(face: StarFace, px: Uint8ClampedArray, art: number, cx: number, cy: number, r: number, soot = true): void {
  const { surface, mass, disc, gathered, marks, shared = false } = face
  const ball = (fb: Framebuffer): void => {
    if (shared || r >= SURFACE_FROM_PX || surface.kind === 'brown' || surface.kind.startsWith('dwarf')) {
      drawStillStar(fb, cx, cy, r, surface)
    } else if (isSwollen(surface.kind)) {
      drawGiant(fb, cx, cy, r, stillMoment(), surface.seed, 1, 1, 1, marks)
    } else {
      drawStar(fb, cx, cy, r, mass, stillMoment(), surface.seed, 1, mass, 1, 1, 0, 1, { gathered, rays: 1, spotted: 0, marks })
    }
  }
  paintArt(px, art, (fb) => {
    if (soot) {
      paintSoot(fb, surface.seed, marks, cx, cy, r, null)
    }
    if (disc !== null) {
      drawDiscHalf(fb, cx, cy, r, disc, false, 0)
    }
    paintMarked(fb, surface.seed, marks, mass, isSwollen(surface.kind), cx, cy, r, () => ball(fb))
    if (disc !== null) {
      drawDiscHalf(fb, cx, cy, r, disc, true, 0)
    }
  })
}

/* The soot of one star of a pair, laid before either, wound by the other. */
export function paintPairSoot({ surface, marks }: StarFace, px: Uint8ClampedArray, art: number, cx: number, cy: number, r: number, partner: Partner): void {
  if (marks !== undefined && marks.soot > 0) {
    paintArt(px, art, (fb) => paintSoot(fb, surface.seed, marks, cx, cy, r, partner))
  }
}

/* A brown dwarf in its birth disc, small enough that the whole disc shows; it grows back as the disc goes. */
export function paintDisced({ surface }: StarFace, lone: LoneDisc, px: Uint8ClampedArray, art: number, full: number): void {
  const c = Math.floor(art / 2)
  paintArt(px, art, (fb) => still.drawLone(fb, lone, full, (r) => drawStillStar(fb, c, c, r, surface)))
}

export function paintLostWorld(kind: RogueKind, px: Uint8ClampedArray, art: number, r: number): void {
  paintArt(px, art, (fb) => drawRogue(fb, art / 2, art / 2, kind, r, LOST_LIGHT))
}
