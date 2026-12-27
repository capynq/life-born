import type { Flight, FlightState } from '../flight/flight'
import type { World } from '../system/storySystem'
import { LAND } from './jump.constants'

/* The world on the side she comes from, as far out as any. */
function firstMet(worlds: readonly World[], way: number): World | undefined {
  const side = (w: World): number => -(w.x * Math.cos(way) + w.y * Math.sin(way))
  return worlds.filter((w) => w.moon < 0).sort((a, b) => side(b) - side(a))[0]
}

/* At rest before a sun that has no worlds, on the side she comes from. */
function bare(sunR: number, way: number): FlightState {
  const out = sunR * LAND.bare
  const x = -Math.sign(Math.cos(way) || 1) * Math.cos(LAND.round) * out
  const y = -Math.sign(Math.sin(way) || 1) * Math.sin(LAND.round) * out
  return { t: 0, by: null, x, y, vx: 0, vy: 0, heading: way }
}

/* Where she comes to rest at a new star, beside the world a dark station goes round if there is one; `way` the heading she came by, `round` that world while the station itself is still to be made. */
export function landfall(flight: Flight, way: number, w: number, h: number, round: World | null = null): void {
  const { system } = flight
  const world = round ?? system.anchors.find((a) => a.world !== null)?.world ?? firstMet(system.worlds, way)
  if (world === undefined) {
    flight.restore(bare(system.sunR, way), w, h)
  } else {
    flight.berth(world, w, h)
  }
}
