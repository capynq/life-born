import type { PlanetSpec, SystemSpec } from '../systems'
import { Z0 } from './closeup'
import { MOON_CLEAR_PX, moonBoundPx, moonOrbitsBlendPx, moonWorldOrbitsPx } from './planetGeometry'
import { drawnPlanetPx } from './planetSize'
import { MOON_ROOM_KEPT } from './worldWear/wear.constants'
import { shownPlanetPx } from './worldWear/wornSize'

/* Moves the paths round a world of radius `r` out of its swollen air, `ball` px large: the widest stays where it is while there is room, and the others keep their order between. */
function clearOfAir(paths: number[], r: number, ball: number): number[] {
  if (ball <= r || paths.length === 0) {
    return paths
  }
  const from = r + MOON_CLEAR_PX
  const to = ball + MOON_CLEAR_PX
  const room = Math.max(...paths) - from
  const share = room <= 0 ? 1 : Math.max(MOON_ROOM_KEPT, (room + from - to) / room)
  for (let j = 0; j < paths.length; j++) {
    paths[j] = to + (paths[j] - from) * share
  }
  return paths
}

/* How far each moon of a planet stands from its centre as drawn at `zoom`, in art px: the one layout the map, the close-up, the craft, the marks and the pointer all go by. It is laid out round the planet at the size it is drawn, past Z0 from its size there, so the disc does not grow over its own moons (a few lone ones apart: planetSize.ts keeps the size in check by neighbours and rings, not by every moon). */
export function moonPathsPx(system: SystemSpec, planet: PlanetSpec, zoom: number, out: number[]): number[] {
  const r = drawnPlanetPx(system, planet, zoom)
  const ball = shownPlanetPx(system, planet, zoom)
  if (ball > r && zoom > Z0) {
    closeMoonPathsPx(system, planet, out)
    for (let j = 0; j < out.length; j++) {
      out[j] *= zoom / Z0
    }
    return out
  }
  return clearOfAir(moonOrbitsBlendPx(r, drawnPlanetPx(system, planet, Z0), planet, moonBoundPx(system, planet.index, zoom), zoom, out), r, ball)
}

/* The same at Z0, from where paths grow with the zoom. */
export function closeMoonPathsPx(system: SystemSpec, planet: PlanetSpec, out: number[]): number[] {
  const r = drawnPlanetPx(system, planet, Z0)
  return clearOfAir(moonWorldOrbitsPx(r, planet, moonBoundPx(system, planet.index, Z0), out), r, shownPlanetPx(system, planet, Z0))
}
