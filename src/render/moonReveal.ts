import { orbitGapWorld, type SystemSpec } from '../systems'
import { Z0 } from './closeup'
import { moonPathsPx } from './moonLayout'
import { MOON_HILL_FRACTION, MOON_MIN_ORBIT_PX, moonOrbitScratch, moonVisible } from './planetGeometry'
import { shownPlanetPx } from './worldWear/wornSize'

const ZOOM_STEP = 1.005

function moonsShow(spec: SystemSpec, planetIndex: number, zoom: number): boolean {
  const planet = spec.planets[planetIndex]
  const px = shownPlanetPx(spec, planet, zoom)
  return moonPathsPx(spec, planet, zoom, moonOrbitScratch).every((orbit) => moonVisible(orbit, px))
}

/* The zoom from which all of a planet's moons are drawn: every path has room, and stands clear of the planet's disc. The paths are laid out round the disc as it stands at Z0 (moonLayout.ts), so they are clear of it by then, and past Z0 they grow at least as fast as it does: it is always reached. */
export function zoomToRevealMoons(spec: SystemSpec, planetIndex: number): number {
  let zoom = MOON_MIN_ORBIT_PX / (MOON_HILL_FRACTION * orbitGapWorld(spec, planetIndex))
  while (!moonsShow(spec, planetIndex, zoom)) {
    zoom = zoom < Z0 ? Math.min(Z0, zoom * ZOOM_STEP) : zoom * ZOOM_STEP
  }
  return zoom
}
