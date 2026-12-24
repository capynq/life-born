import type { PlanetSpec } from '../systems'
import { moonBasePx, bodyRadiusPx, Z0 } from './closeup'
import type { End } from './craftWay'
import { moonPathsPx } from './moonLayout'
import { MOON_DOT_PX, moonAnchorInto, planetAnchorInto, planetRadiusPx, type Point } from './planetGeometry'
import { ballShare, shownPlanetPx } from './worldWear/wornSize'
import type { ActiveSystem, SceneState } from './sceneState'

/* Where a body of a system stands as it is drawn now, whichever scene draws it: the close-up's own actor, else the map's place (LB-141). One answer, so a craft's lane goes on when the close-up takes its world over. */

const at: Point = { x: 0, y: 0 }
const orbits: number[] = []

export interface MoonEnd extends End {
  orbit: number
}

function actorOf(state: SceneState, sys: ActiveSystem, slot: number, moon: number | null, into: End): boolean {
  const { close } = state
  if (close === undefined || close.starId !== sys.id) {
    return false
  }
  for (const a of close.actors) {
    if (a.planetIndex === slot && a.moonIndex === moon && (a.alpha ?? 1) > 0) {
      into.x = a.sx
      into.y = a.sy
      into.r = a.r * ballShare(a.wear)
      return true
    }
  }
  return false
}

/* The bearing of the system's middle, where its light comes from. */
export const lightAt = (sys: ActiveSystem, p: Point): number => Math.atan2(sys.sy - p.y, sys.sx - p.x)

export function planetPlace(state: SceneState, sys: ActiveSystem, p: PlanetSpec, zoom: number, t: number, into: End = { x: 0, y: 0, r: 0 }): End {
  if (actorOf(state, sys, p.index, null, into)) {
    return into
  }
  planetAnchorInto(at, sys.sx, sys.sy, zoom, p, t)
  into.x = at.x
  into.y = at.y
  into.r = shownPlanetPx(sys.full, p, zoom)
  return into
}

/* How far a world is turned beyond its own turning, in radians: by the player's hand, and by the slow turn the close-up gives the world it looks at while the clock hardly moves. */
export function viewTurnOf(state: SceneState, sys: ActiveSystem, slot: number): number {
  const { close } = state
  if (close === undefined || close.starId !== sys.id) {
    return 0
  }
  return close.actors.find((a) => a.planetIndex === slot && a.moonIndex === null)?.draw?.viewLon ?? 0
}

/* A moon's place round its planet at `home`, and how far its path stands from it. */
export function moonPlace(state: SceneState, sys: ActiveSystem, p: PlanetSpec, home: End, moon: number, zoom: number, t: number, into: MoonEnd = { x: 0, y: 0, r: 0, orbit: 0 }): MoonEnd {
  into.orbit = moonPathsPx(sys.full, p, zoom, orbits)[moon]
  if (actorOf(state, sys, p.index, moon, into)) {
    return into
  }
  moonAnchorInto(at, home.x, home.y, into.orbit, p.moons[moon], t)
  into.x = at.x
  into.y = at.y
  into.r = zoom <= Z0 ? MOON_DOT_PX : Math.max(MOON_DOT_PX, bodyRadiusPx(moonBasePx(planetRadiusPx(p.radiusEarth), p.moons[moon].radiusEarth, p.radiusEarth), zoom))
  return into
}
