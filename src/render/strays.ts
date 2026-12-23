import type { SunIndex } from '../systems/pairStars'
import type { Camera } from './camera'
import { lodGrow } from './closeup'
import type { Framebuffer } from './framebuffer'
import { drawGiant, drawStar, drawWhiteDwarf } from './stars'
import { DRESSED_FROM_PX, HALO_TABLE_PX } from './star.constants'

/* What a pair leaves on the page when it ends (LB-137). The sim ends it in one step: two stars drawn far apart are one body the next moment, or none. Here each goes on from where it was drawn. */

/* A star the sim no longer has, on its way into the body it became part of. */
export interface Ghost {
  id: number
  sun: SunIndex
  mass: number
  /* The time a dead one has cooled, else its age. */
  age: number
  dwarf: boolean
  giant: boolean
  /* Its radius up to Z0, art pixels. */
  disc: number
  /* From the body's place in the view, world units. */
  dx: number
  dy: number
  /* Nothing of it will be seen in that body: it dwindles on the way. */
  lost?: boolean
}

/* A body not yet where the sim has it. The view holds it at the middle of its worlds' paths, and the body itself is drawn `dx`, `dy` from there. */
export interface Stray {
  dx: number
  dy: number
  ghosts: Ghost[]
}

interface StrayView {
  x: ArrayLike<number>
  y: ArrayLike<number>
  id?: ArrayLike<number>
  pairs?: { readonly strays?: ReadonlyMap<number, Stray>; readonly gone?: readonly Ghost[] } | undefined
}

export function strayAt(view: StrayView, i: number): Stray | undefined {
  const strays = view.pairs?.strays
  return strays === undefined || strays.size === 0 || view.id === undefined ? undefined : strays.get(view.id[i])
}

/* Where a body is drawn. A pair the page draws as two has its own (pairPlace.ts). */
export function bodyPlaceInto(out: { x: number; y: number }, view: StrayView, i: number): { x: number; y: number } {
  const stray = strayAt(view, i)
  out.x = view.x[i] + (stray?.dx ?? 0)
  out.y = view.y[i] + (stray?.dy ?? 0)
  return out
}

/* Stars on their way to `x`, `y`, under what is there. */
export function drawGhosts(fb: Framebuffer, ghosts: readonly Ghost[], x: number, y: number, camera: Camera, realTime: number, dim = 1): void {
  const grow = lodGrow(camera.zoom)
  const pad = HALO_TABLE_PX * grow
  for (const g of ghosts) {
    const sx = camera.worldToScreenX(x + g.dx)
    const sy = camera.worldToScreenY(y + g.dy)
    if (sx < -pad || sy < -pad || sx > fb.width + pad || sy > fb.height + pad) {
      continue
    }
    if (g.dwarf) {
      drawWhiteDwarf(fb, sx, sy, g.age, grow)
    } else if (g.giant) {
      drawGiant(fb, sx, sy, g.disc, realTime, g.id, dim, grow)
    } else {
      drawStar(fb, sx, sy, g.disc, g.mass, realTime, g.id, dim, g.mass, grow, dim, 0, 1, g.disc >= DRESSED_FROM_PX ? { spotted: 0, gathered: 1, rays: 1 } : undefined)
    }
  }
}
