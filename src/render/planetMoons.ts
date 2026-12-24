import type { PlanetSpec } from '../systems'
import type { Framebuffer } from './framebuffer'
import { groundPut } from './groundPut'
import { C } from './palette'
import { TAU, LOOK, ORBIT_MAX_DOTS, moonDrawPx, moonShown, moonAnchorInto, planetRadiusPx } from './planetGeometry'
import { moonInFront, planeOf, type MoonPlane } from './moonPlane'
import { put } from './planetPrimitives'
import { moonAngleAt, type Light } from './closeFrame'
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
  plane?: MoonPlane,
): void {
  const cos = plane?.cos ?? 1
  const sin = plane?.sin ?? 0
  const flat = plane?.flat ?? 1
  const dots = Math.min(ORBIT_MAX_DOTS, Math.max(12, Math.ceil((TAU * orbit) / MOON_RING_STEP_PX)))
  for (let k = 0; k < dots; k++) {
    const a = (TAU * k) / dots
    const u = orbit * Math.cos(a)
    const v = orbit * Math.sin(a) * flat
    const x = sx + u * cos - v * sin
    const y = sy + u * sin + v * cos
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
  if (before) {
    p.moons.forEach((m, j) => {
      const plane = planeOf(m)
      if (moonShown(m, orbits[j], planetPx) && plane?.path !== 0) {
        drawMoonRing(fb, sx, sy, orbits[j], alpha * (plane?.path ?? 1), plane)
      }
    })
  }
  p.moons.forEach((m, j) => {
    if (!moonShown(m, orbits[j], planetPx) || moonInFront(m, moonAngleAt(m, t)) === before) {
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
