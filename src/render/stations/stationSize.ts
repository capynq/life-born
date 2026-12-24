import { smoothstep } from '../flight'
import { craftScale } from '../ships/shipSize'
import { CRAFT_FULL_ZOOM } from '../ships/ships.constants'
import { orbitReach, orbitRise } from './stationOrbit'
import type { StationLook } from './stationRule'
import { SHOWN_FROM_PX, SHOWN_FULL_PX, STATION_WIDTH, WORLD_SHARE, WORLD_SHARE_STAGE } from './stations.constants'

const FULL = craftScale(CRAFT_FULL_ZOOM)

/* How far stations have come in over a world drawn `r` in radius, 0 to 1. */
export const shownOver = (r: number): number => smoothstep((r - SHOWN_FROM_PX) / (SHOWN_FULL_PX - SHOWN_FROM_PX))

/* A station's drawn width in art pixels over a world drawn `r` in radius: the one size rule of stations. It grows with the craft that fly to it, is never wide beside its world, and never falls on the way in. */
export function stationPx(grown: number, zoom: number, r: number): number {
  const k = Math.min(STATION_WIDTH.length - 2, Math.floor(grown))
  const wide = STATION_WIDTH[k] + (STATION_WIDTH[k + 1] - STATION_WIDTH[k]) * (grown - k)
  const own = wide * Math.min(1, craftScale(zoom) / FULL)
  return Math.min(own, r * (WORLD_SHARE + WORLD_SHARE_STAGE * grown)) * shownOver(r)
}

/* The reaches, in world radii, a home's name is placed from so that no station of its comes under the name: `up` over and under it, `side` to its right and left, where the orbit is seen at its widest. They stay as long as its facts do, so the name does not follow the stations round. */
export function nameReach(stations: readonly StationLook[], ring: number, joined: number): { up: number; side: number } {
  const half = stations.reduce((most, s) => Math.max(most, (WORLD_SHARE + WORLD_SHARE_STAGE * s.grown) / 2), 0)
  return half === 0 ? { up: 1, side: 1 } : { up: Math.max(1, orbitRise(ring, joined) + half), side: orbitReach(ring, joined) + half }
}
