import type { Framebuffer } from '../render/framebuffer'
import { drawPairGround, drawPairStars } from '../render/pairDraw'
import { newPairNow, placeDiscs } from '../render/pairNow'
import { swarmedDiscs } from '../render/swarmSize'
import type { PairDisplay } from '../systems/pairDisplay'
import { drawnShapeOf, farthestOf } from '../systems/pairOrbit'
import { pairStarOf } from '../systems/pairStars'

/* A pair in a lab's cell, its planets' centre at `x`, `y`: its paths, then its stars. */
export function drawPairCell(fb: Framebuffer, x: number, y: number, ppw: number, pair: PairDisplay, id: number, t: number, realTime: number): void {
  const now = newPairNow(id, pair, t, true)
  const discs = swarmedDiscs(pair, ppw)
  const places = placeDiscs(now, ppw, discs, now.reach, now.places)
  const body = { age: 0, life: 1, giant: false }
  const picture = { id, pair, motion: now.motion, places, discs, cx: x - places.cx * ppw, cy: y - places.cy * ppw, ppw, stars: [pairStarOf(pair, 0, body), pairStarOf(pair, 1, body)] as const, realTime, dim: 1 }
  drawPairGround(fb, picture, 1)
  drawPairStars(fb, picture)
}

/* How far a pair's stars reach from what its planets circle, world units. */
export function pairCellReach(pair: PairDisplay): number {
  return farthestOf(drawnShapeOf(pair))
}
