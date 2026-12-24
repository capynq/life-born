import type { PlanetSpec } from '../../systems'
import type { WorldWear } from '../../systems/rareWorlds'
import type { Framebuffer } from '../framebuffer'
import { CORE_BALL, PUFF_BALL, STILL } from './wear.constants'
import { drawWearTail, drawWorn } from './wearDraw'

const light = { x: -1, y: 0 }

/* A worn world in a small picture of its own: drawn smaller where it has a tail to show or a swollen air. `full` is its radius with nothing round it; the globe's radius is returned. */
export function drawWearStill(fb: Framebuffer, planet: PlanetSpec, wear: Readonly<WorldWear>, full: number, toStar: { x: number; y: number }, globe: (r: number) => void): number {
  const c = Math.floor(fb.width / 2)
  const long = Math.hypot(toStar.x, toStar.y) || 1
  light.x = toStar.x / long
  light.y = toStar.y / long
  const tail = Math.max(wear.air, wear.dust, wear.core)
  const r = (full * (1 - (1 - STILL.small) * tail)) / ((1 + PUFF_BALL.grows * wear.puff) * (1 - CORE_BALL.shrinks * wear.core))
  drawWearTail(fb, planet, wear, c, c, r, light, 1)
  drawWorn(fb, planet, wear, c, c, r, light, 1, globe)
  return r
}
