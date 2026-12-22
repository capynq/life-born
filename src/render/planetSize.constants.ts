import type { Composition, PlanetClass } from '../systems'
import { Z0 } from './closeup'
import { CAGE_PX, ROOM_GAP_PX } from './swarmSize.constants'

/* On the map a planet is drawn this many times the size it has at Z0, so a small world shows what it is (LB-134, the art sheet worlds/system.png). It holds that size through the start of the close-up until its own growth past Z0 has caught up, at HOLD_END_ZOOM, so it never gets smaller on the way in. */
export const GROW = 1.5
export const HOLD_END_ZOOM = GROW * Z0
/* Growth stops this far short of a neighbour's path, and at the smallest plates a star can stand in (they grow with the star past Z0). */
export const PATH_CLEAR_PX = 0.5
export const STAR_CLEAR_PX = CAGE_PX[0] + ROOM_GAP_PX
/* The bearings at which two paths are compared. */
export const PATH_BEARINGS = 24
/* The halvings by which the largest size that keeps a planet's moons in their places is found. */
export const CAP_HALVINGS = 30
/* A giant's class is its composition, and every other class has the same small chance of a ring, so whether a world is ringed asks nothing of its star. */
export const RING_CLASS: Partial<Record<Composition, PlanetClass>> = { gasGiant: 'gas-giant', iceGiant: 'ice-giant', hotJupiter: 'hot-jupiter', subNeptune: 'sub-neptune' }
export const RING_CLASS_OTHER: PlanetClass = 'barren'
