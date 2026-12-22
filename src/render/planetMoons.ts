import { type PlanetSpec } from '../systems'
import type { Framebuffer } from './framebuffer'
import { groundPut } from './groundPut'
import { C } from './palette'
import { TAU, LOOK, ORBIT_MAX_DOTS, moonDrawPx, moonVisible, moonAnchorInto, planetRadiusPx } from './planetGeometry'
import { put } from './planetPrimitives'
import { isFrontPhase, moonAngleAt, type Light } from './closeFrame'
import { drawFlatWorld } from './smallWorld'
import { MOON_GLOBE_FROM_PX } from './smallWorld.constants'
import type { Point } from './planetGeometry'

/* A moon's path is dim ground like an orbit, so the moon itself and its planet stand out. */
const MOON_PATH_INK = C.indigo

const MOON_PATH_ALPHA = 0.5

const MOON_RING_STEP_PX = 3

const scratchPoint: Point = { x: 0, y: 0 }

/* A moon's one pixel: ice past the frost line, rock inside it, the family's biggest moon the brighter of each. The same ink on the map and past Z0. */
export function moonInk(p: PlanetSpec, moonIndex: number, frostX: number): number {
  const icy = p.x > frostX
  let biggest = 0
  for (let j = 1; j < p.moons.length; j++) {
    biggest = p.moons[j].radiusEarth > p.moons[biggest].radiusEarth ? j : biggest
  }
  return moonIndex === biggest ? (icy ? C.glacier : C.rock) : icy ? C.steel : C.darkRock
}

export function drawMoonRing(
  fb: Framebuffer,
  sx: number,
  sy: number,
  orbit: number,
  alpha: number,
): void {
  const dots = Math.min(ORBIT_MAX_DOTS, Math.max(12, Math.ceil((TAU * orbit) / MOON_RING_STEP_PX)))
  for (let k = 0; k < dots; k++) {
    const a = (TAU * k) / dots
    const x = sx + orbit * Math.cos(a)
    const y = sy + orbit * Math.sin(a)
    groundPut(fb, Math.floor(x), Math.floor(y), MOON_PATH_INK, alpha * MOON_PATH_ALPHA)
  }
}

/* A planet's moons on the map with their paths, `orbits` px from its centre: the paths and the moons behind it are drawn before the planet itself (`before`), the ones in front after it. */
export function drawMoons(
  fb: Framebuffer,
  sx: number,
  sy: number,
  planetPx: number,
  p: PlanetSpec,
  orbits: readonly number[],
  zoom: number,
  t: number,
  alpha: number,
  light: Light,
  frostX: number,
  before: boolean,
): void {
  const planetBasePx = planetRadiusPx(p.radiusEarth)
  for (const orbit of orbits) {
    if (before && moonVisible(orbit, planetPx)) {
      drawMoonRing(fb, sx, sy, orbit, alpha)
    }
  }
  p.moons.forEach((m, j) => {
    if (!moonVisible(orbits[j], planetPx) || isFrontPhase(moonAngleAt(m, t)) === before) {
      return
    }
    moonAnchorInto(scratchPoint, sx, sy, orbits[j], m, t)
    const moonPx = moonDrawPx(planetBasePx, m, p.radiusEarth, zoom)
    if (moonPx >= MOON_GLOBE_FROM_PX) {
      drawFlatWorld(fb, scratchPoint.x, scratchPoint.y, moonPx, LOOK.barren, false, null, light, alpha)
    } else {
      put(fb, scratchPoint.x, scratchPoint.y, moonInk(p, j, frostX), alpha)
    }
  })
}
