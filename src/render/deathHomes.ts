import type { Galaxy } from '../galaxies/tracker'
import type { Camera } from './camera'
import { HOME_REACH } from './linger.constants'
import { nearImage } from './period'
import type { BodyView } from './view'

/* What a cloud drifts with: the body it left, or with none left its galaxy as a whole, whose centre was last seen at `atX`, `atY`. With neither it stays where it was. */
export interface Ride {
  x: number
  y: number
  bodyId: number
  index: number
  home: Galaxy | null
  tiedTo: number
  atX: number
  atY: number
}

export type AnchorOf = (uid: number) => { x: number; y: number } | undefined

export function homeOf(galaxies: readonly Galaxy[], ride: Ride): Galaxy | null {
  if (ride.bodyId >= 0) {
    for (const g of galaxies) {
      if (g.members.has(ride.bodyId)) {
        return g
      }
    }
  }
  let best: Galaxy | null = null
  let near = HOME_REACH
  for (const g of galaxies) {
    const d = g.radius > 0 ? Math.hypot(ride.x - g.cx, ride.y - g.cy) / g.radius : Infinity
    if (d < near) {
      near = d
      best = g
    }
  }
  return best
}

/* Moves the rides that have a body to it, with one pass over the bodies at most; a body that is gone leaves its ride to the galaxy. */
export function follow(rides: readonly Ride[], view: BodyView | null, camera: Camera, anchorOf: AnchorOf): void {
  const ids = view?.id
  if (view !== null && ids !== undefined && view.count > 0) {
    const lost = new Map<number, Ride>()
    for (const r of rides) {
      if (r.bodyId >= 0 && !(r.index >= 0 && r.index < view.count && ids[r.index] === r.bodyId)) {
        r.index = -1
        lost.set(r.bodyId, r)
      }
    }
    for (let i = 0; i < view.count && lost.size > 0; i++) {
      const found = lost.get(ids[i])
      if (found !== undefined) {
        found.index = i
        lost.delete(ids[i])
      }
    }
    for (const r of rides) {
      if (r.bodyId >= 0 && r.index >= 0) {
        r.x = view.x[r.index]
        r.y = view.y[r.index]
      } else {
        r.bodyId = -1
      }
    }
  }
  for (const r of rides) {
    if (r.bodyId < 0) {
      drift(r, anchorOf, camera.period)
    }
    r.x = nearImage(r.x, camera.x, camera.period)
    r.y = nearImage(r.y, camera.y, camera.period)
  }
}

/* It moves as far as the galaxy's drawn centre does, the one its outline and the camera follow; the tracker's own centre jumps at every pass. */
function drift(ride: Ride, anchorOf: AnchorOf, period: number): void {
  const uid = ride.home?.uid ?? -1
  const at = uid < 0 ? undefined : anchorOf(uid)
  if (at === undefined) {
    ride.tiedTo = -1
    return
  }
  if (ride.tiedTo === uid) {
    ride.x += nearImage(at.x, ride.atX, period) - ride.atX
    ride.y += nearImage(at.y, ride.atY, period) - ride.atY
  }
  ride.tiedTo = uid
  ride.atX = at.x
  ride.atY = at.y
}
