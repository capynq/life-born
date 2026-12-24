import { smoothstep } from '../flight'
import { craftScale, shipPx } from '../ships/shipSize'
import { CRAFT_FULL_ZOOM, PURPOSE } from '../ships/ships.constants'
import { STATION_WIDTH } from '../stations/stations.constants'
import { DEPOT_SHARE, DEPOT_WIDTH, RIG_EASE, RIG_NEAR_ZOOM, RIG_PX, RIG_SHIP_SHARE, SCOOP_FROM_PX, SCOOP_FULL_PX, SHIP_SHARE } from './mining.constants'
import { DEPOT_RISE, DEPOT_SIDE } from './scoopWay'

/* The one size rule of the miners (LB-143): all of it grows with the craft that fly there, none is wide beside the body it works, and nothing gets smaller on the way in. */

const FULL = craftScale(CRAFT_FULL_ZOOM)
const LAST = STATION_WIDTH.length - 1

const between = ([a, b]: readonly [number, number], t: number): number => a + (b - a) * Math.min(1, Math.max(0, t))

export const scoopShown = (r: number): number => smoothstep((r - SCOOP_FROM_PX) / (SCOOP_FULL_PX - SCOOP_FROM_PX))

/* A tank station's drawn width over a giant drawn `r` in radius: one pixel at least once it shows. */
export function depotPx(grown: number, zoom: number, r: number): number {
  const age = grown / LAST
  const own = between(DEPOT_WIDTH, age) * Math.min(1, craftScale(zoom) / FULL)
  return Math.max(1, Math.min(own, r * between(DEPOT_SHARE, age))) * scoopShown(r)
}

export const scoopShipPx = (zoom: number, r: number): number => Math.min(shipPx(PURPOSE.miner, zoom), r * SHIP_SHARE) * scoopShown(r)

export const rigPx = (zoom: number): number => RIG_PX * craftScale(zoom) * Math.min(1, Math.pow(zoom / RIG_NEAR_ZOOM, RIG_EASE))

export const rigShipPx = (zoom: number): number => Math.min(shipPx(PURPOSE.miner, zoom), rigPx(zoom) * RIG_SHIP_SHARE)

/* The reaches, in the giant's radii, a name is placed from to clear its scoop wherever that is on its orbit: `up` over and under it, `side` to its right and left. */
export function scoopReach(grown: number): { up: number; side: number } {
  const half = 0.6 * between(DEPOT_SHARE, grown / LAST)
  return { up: Math.max(1, DEPOT_RISE + half), side: DEPOT_SIDE + half }
}
