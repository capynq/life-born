import type { Galaxy } from '../galaxies/tracker'
import type { Camera } from './camera'
import { HOME_REACH } from './linger.constants'
import { nearImage } from './period'
import { bodyPlaceInto } from './strays'
import type { BodyView } from './view'

/* What a cloud drifts with: the body it left, or with none left its galaxy as a whole, whose centre was last seen at `atX`, `atY`. With neither it stays where it was. */
export interface Ride {
  x: number
  y: number
  bodyId: number
  index: number
  home: Galaxy | null
  /* Where from the body it stays, in world units: set where another star than that body died, null for a cloud round the body itself. "here" until the body is first found: then it is wherever the cloud is now. */
  off: { x: number; y: number } | 'here' | null
  tiedTo: number
  atX: number
  atY: number
}

export type AnchorOf = (uid: number) => { x: number; y: number } | undefined

const at = { x: 0, y: 0 }

/* The galaxy that has the body, else the one it lies in: the nearest by its own radius, whichever copy of the box either was last seen in. */
export function homeOf(galaxies: readonly Galaxy[], ride: Pick<Ride, 'x' | 'y' | 'bodyId'>, period: number): Galaxy | null {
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
    const d = g.radius > 0 ? Math.hypot(nearImage(ride.x, g.cx, period) - g.cx, nearImage(ride.y, g.cy, period) - g.cy) / g.radius : Infinity
    if (d < near) {
      near = d
      best = g
    }
  }
  return best
}

/* Moves the rides that have a body to it, with one pass over the bodies at most; a body that is gone leaves its ride to the galaxy. */
export function follow(rides: readonly Ride[], view: BodyView | null, camera: Camera, anchorOf: AnchorOf): void {
  if (rides.length === 0) {
    return
  }
  const ids = view?.id
  if (view !== null && ids !== undefined && view.count > 0) {
    const lost = new Set<number>()
    for (const r of rides) {
      if (r.bodyId >= 0 && !(r.index >= 0 && r.index < view.count && ids[r.index] === r.bodyId)) {
        r.index = -1
        lost.add(r.bodyId)
      }
    }
    for (let i = 0; i < view.count && lost.size > 0; i++) {
      if (lost.delete(ids[i])) {
        for (const r of rides) {
          r.index = r.bodyId === ids[i] ? i : r.index
        }
      }
    }
    for (const r of rides) {
      if (r.bodyId >= 0 && r.index >= 0) {
        const { x, y } = bodyPlaceInto(at, view, r.index)
        if (r.off === 'here') {
          r.off = { x: nearImage(r.x, x, camera.period) - x, y: nearImage(r.y, y, camera.period) - y }
        }
        r.x = x + (r.off?.x ?? 0)
        r.y = y + (r.off?.y ?? 0)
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
