import { BIOME } from '../../../surface/biomes'
import { FORE } from '../land/field'
import { netOf, type CityNet } from '../life/net'
import { biomeOf } from '../light/albedo'
import { PATCH_COLS, PATCH_ROWS, type CloserSite } from '../types'
import type { TownBake } from './townBake'

/* What the page itself must know of a town's plan: per lot, in the order they are built on, a draw, the way it lies and how far (layers.ts, way/lotWay.ts); the middle of the town in the core; and the ways to the water and the hills. */
export interface TownGuide {
  count: number
  u: Float32Array
  a: Float32Array
  d: Float32Array
  cx: number
  cy: number
  toWater: readonly [number, number]
  toHill: readonly [number, number]
  /* The middle of the town on the ground, the streets as those who walk them need them, how cold it is there (0 to 1), and whether rain never falls. */
  x: number
  y: number
  net: CityNet
  cold: number
  dry: boolean
}

/* The way to the nearest cell of a kind from the middle one, [0, 0] where there is none. */
function wayTo(field: Float32Array): [number, number] {
  let best = Infinity
  let way: [number, number] = [0, 0]
  for (let k = 0; k < field.length; k++) {
    const dx = (k % PATCH_COLS) - (PATCH_COLS >> 1)
    const dy = Math.floor(k / PATCH_COLS) - (PATCH_ROWS >> 1)
    const far = Math.hypot(dx, dy)
    if (field[k] > 0.5 && far > 0 && far < best) {
      best = far
      way = [dx / far, dy / far]
    }
  }
  return way
}

export function guideOf(bake: TownBake, site: CloserSite): TownGuide {
  const { plan, land } = bake
  const { x, y } = plan.centre
  return { count: plan.count, u: plan.u.slice(), a: plan.a.slice(), d: plan.d.slice(), cx: Math.round(plan.centre.x), cy: Math.round(plan.centre.y * FORE), toWater: wayTo(site.water), toHill: wayTo(site.rough), x, y, net: netOf(land, plan), cold: land.cold(x, y), dry: biomeOf(site) === BIOME.hotDesert }
}
