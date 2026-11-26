import { Kind, radiusFor } from '../sim/bodies'
import { B_CRIT, R_DISC_OUT } from './closeHoleOrbit'
import { lodGrow } from './closeup'
import { GIANT_CORE_CAP_PX, STAR_CORE_CAP_PX } from './stars'

/* A hole is sized by its disc, on the star rule: the disc's outer rim is the world radius times the zoom up to a cap, held at the cap to Z0 and grown with the zoom past it; the shadow is the rim over DISC_SPAN. The cap follows the sim's own size law, the cube root of the mass, anchored so a hole of GIANT_MASS spans a giant. A stellar hole (7 to about 60 game mass: a neutron star past its limit, or a third of a star of 60 and up) is drawn from a star's size to a giant's, never larger; a galaxy's central hole (from SMBH.floorMass, 150) is bigger by its mass, up to twice a giant. */
export const DISC_SPAN = R_DISC_OUT / B_CRIT
export const GIANT_MASS = 60
export const RIM_MIN_PX = STAR_CORE_CAP_PX
export const RIM_MAX_PX = 2 * GIANT_CORE_CAP_PX
export const HOLE_SHADOW_MAX_PX = RIM_MAX_PX / DISC_SPAN

export function holeRimCapPx(mass: number): number {
  return Math.min(RIM_MAX_PX, Math.max(RIM_MIN_PX, GIANT_CORE_CAP_PX * Math.cbrt(Math.max(0, mass) / GIANT_MASS)))
}

/* The world radius of a hole is RADIUS_FACTOR times the cube root of its mass, so the cap can be read from either. */
function massOfRadius(worldRadius: number): number {
  const unit = radiusFor(Kind.BlackHole, 1)
  return Math.pow(Math.max(0, worldRadius) / unit, 3)
}

/* The shadow radius at Z0 and below once the rim has reached its cap: the close-up's base size. */
export function holeShadowBasePx(mass: number): number {
  return holeRimCapPx(mass) / DISC_SPAN
}

/* The shadow radius up to Z0, before the growth past it. */
export function holeMapShadowPx(worldRadius: number, zoom: number): number {
  return Math.min(worldRadius * zoom, holeRimCapPx(massOfRadius(worldRadius))) / DISC_SPAN
}

/* The true shadow radius on screen, in art px, which may be under a pixel: the renderer draws the shadow and photon ring at least a pixel wide and lets the disc fade with its true size. */
export function holeShadowPx(worldRadius: number, zoom: number): number {
  return holeMapShadowPx(worldRadius, zoom) * lodGrow(zoom)
}
