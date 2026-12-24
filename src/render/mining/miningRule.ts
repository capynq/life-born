import type { PlanetSpec } from '../../systems'
import { nearestWorlds } from '../../systems/nearWorlds'
import type { BeltSpec } from '../../systems/types'
import type { ColonyLook } from '../colonies/colonyRule'
import { MAX_HOP_LANES, NEAR_WORLDS } from '../sceneTraffic.constants'
import type { StationLook } from '../stations/stationRule'
import { STATE, STATION } from '../stations/stations.constants'
import { BASE_FROM, BASE_GROWS, BASE_LEAST, BASE_MOST, RIGS, SCOOP_FROM, SCOOP_NEXT, SCOOP_SHIPS } from './mining.constants'

/* What a people mines in its home system (LB-143). The sim flies its ore between the seat, the seat's first moons and the worlds nearest the seat: bases stand on those moons and scoops work the giants among those worlds. Nothing is flown to a belt, so its rigs are a modest sign of the people's age and wealth alone. All of it goes by the people's main station, so whatever has no station has none of these, and what is dark or broken there is so here. */

export interface ScoopSite {
  planet: PlanetSpec
  /* None while it is dark or broken. */
  ships: number
}

/* The base on the seat's `moon`th moon, null for none: a colony's own look, small. */
export function moonBaseOf(works: StationLook | undefined, moon: number, hue: number): ColonyLook | null {
  const from = BASE_FROM[moon]
  if (works === undefined || from === undefined || works.grown < from) {
    return null
  }
  const grown = BASE_LEAST + (BASE_MOST - BASE_LEAST) * Math.min(1, (works.grown - from) / BASE_GROWS)
  return { grown, lit: works.state === STATE.live ? 1 : 0, hue, ruined: works.state === STATE.broken }
}

/* The giants a people's trips reach that have a scoop, the nearest first, as the lanes choose them. */
export function scoopSites(works: StationLook | undefined, seat: number, planets: readonly PlanetSpec[]): ScoopSite[] {
  const home = planets.find((p) => p.index === seat)
  if (works === undefined || home === undefined) {
    return []
  }
  return nearestWorlds(planets, home)
    .slice(0, works.grown < STATION.wheel ? NEAR_WORLDS : MAX_HOP_LANES)
    .filter((p) => p.composition === 'gasGiant' || p.composition === 'iceGiant')
    .map((planet, k) => ({ planet, age: works.grown - SCOOP_FROM - k * SCOOP_NEXT }))
    .filter(({ age }) => age >= 0)
    .map(({ planet, age }) => ({ planet, ships: works.state === STATE.live ? SCOOP_SHIPS.filter((from) => age >= from).length : 0 }))
}

export function rigsOf(works: StationLook | undefined, kind: BeltSpec['kind']): number {
  const { from, each, most } = RIGS[kind]
  return works === undefined || works.grown < from ? 0 : Math.min(most, 1 + Math.floor((works.grown - from) / each))
}
