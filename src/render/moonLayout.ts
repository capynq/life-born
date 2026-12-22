import type { PlanetSpec, SystemSpec } from '../systems'
import { Z0 } from './closeup'
import { moonBoundPx, moonOrbitsBlendPx, moonWorldOrbitsPx } from './planetGeometry'
import { drawnPlanetPx } from './planetSize'

/* How far each moon of a planet stands from its centre as drawn at `zoom`, in art px: the one layout the map, the close-up, the craft, the marks and the pointer all go by. It is laid out round the planet at the size it is drawn, past Z0 from its size there, so the disc does not grow over its own moons (a few lone ones apart: planetSize.ts keeps the size in check by neighbours and rings, not by every moon). */
export function moonPathsPx(system: SystemSpec, planet: PlanetSpec, zoom: number, out: number[]): number[] {
  return moonOrbitsBlendPx(drawnPlanetPx(system, planet, zoom), drawnPlanetPx(system, planet, Z0), planet, moonBoundPx(system, planet.index, zoom), zoom, out)
}

/* The same at Z0, from where paths grow with the zoom. */
export function closeMoonPathsPx(system: SystemSpec, planet: PlanetSpec, out: number[]): number[] {
  return moonWorldOrbitsPx(drawnPlanetPx(system, planet, Z0), planet, moonBoundPx(system, planet.index, Z0), out)
}
