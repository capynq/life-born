import { Kind } from '../sim/bodies'
import { systemViewAlpha, type Camera } from './camera'
import { ART_SCALE } from '../config'
import { planetAnchorInto, planetPickReachPx, type Point } from './planets'
import { clampedRadiusPx, systemCollectRadiusPx } from './scene'
import { systemOfStar } from '../systems'

export interface PickView {
  count: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  radius: ArrayLike<number>
  flags?: ArrayLike<number>
}

export type PickHit =
  | { kind: 'body'; index: number }
  | { kind: 'planet'; starIndex: number; starId: number; planetIndex: number }

const PICK_RADIUS_PAD_PX = 2
const STAR_PICK_PAD_PX = 3
const MIN_BODY_PICK_PX = 6
const SYSTEM_PICK_MIN_ALPHA = 0.5

function priorityOf(kind: number): number {
  switch (kind) {
    case Kind.Star:
    case Kind.BlackHole:
    case Kind.WhiteDwarf:
    case Kind.NeutronStar:
      return 2
    case Kind.Planet:
    case Kind.Comet:
      return 1
    case Kind.Dust:
      return 0
    default:
      return -1
  }
}

function bodyReachPx(kind: number, flags: number, radiusWorld: number, zoom: number, realTime: number): number {
  const size = Math.max(1, radiusWorld * zoom)
  if (kind === Kind.Star) {
    return clampedRadiusPx(kind, flags, size, realTime) + STAR_PICK_PAD_PX
  }
  if (kind === Kind.BlackHole) {
    return Math.max(MIN_BODY_PICK_PX, clampedRadiusPx(kind, flags, size, realTime) + PICK_RADIUS_PAD_PX)
  }
  return Math.max(MIN_BODY_PICK_PX, size + PICK_RADIUS_PAD_PX)
}

export function pickBody(view: PickView, camera: Camera, sx: number, sy: number, realTime = 0): number {
  let best = -1
  let bestPriority = -1
  let bestDistance = Number.POSITIVE_INFINITY
  for (let i = 0; i < view.count; i++) {
    const priority = priorityOf(view.kind[i])
    if (priority < 0) {
      continue
    }
    const distance = Math.hypot(camera.worldToScreenX(view.x[i]) - sx, camera.worldToScreenY(view.y[i]) - sy)
    const flags = view.flags ? view.flags[i] : 0
    const reach = bodyReachPx(view.kind[i], flags, view.radius[i], camera.zoom, realTime)
    if (distance > reach) {
      continue
    }
    const wins =
      best < 0 ||
      priority > bestPriority ||
      (priority === bestPriority && (distance < bestDistance || (distance === bestDistance && view.id[i] < view.id[best])))
    if (wins) {
      best = i
      bestPriority = priority
      bestDistance = distance
    }
  }
  return best
}

export function pickTarget(
  view: PickView,
  camera: Camera,
  sx: number,
  sy: number,
  systemTime: number,
  worldSeed: number,
  realTime = 0,
): PickHit | null {
  const alpha = systemViewAlpha(camera.zoom * ART_SCALE)
  if (alpha >= SYSTEM_PICK_MIN_ALPHA) {
    const planet = pickPlanet(view, camera, sx, sy, systemTime, worldSeed)
    if (planet !== null) {
      return planet
    }
  }
  const index = pickBody(view, camera, sx, sy, realTime)
  return index < 0 ? null : { kind: 'body', index }
}

function pickPlanet(
  view: PickView,
  camera: Camera,
  sx: number,
  sy: number,
  systemTime: number,
  worldSeed: number,
): PickHit | null {
  const collect = systemCollectRadiusPx(camera.zoom)
  const anchor: Point = { x: 0, y: 0 }
  let best: PickHit | null = null
  let bestDistance = Number.POSITIVE_INFINITY
  for (let i = 0; i < view.count; i++) {
    if (view.kind[i] !== Kind.Star) {
      continue
    }
    const starX = camera.worldToScreenX(view.x[i])
    const starY = camera.worldToScreenY(view.y[i])
    if (Math.hypot(starX - sx, starY - sy) > collect) {
      continue
    }
    const spec = systemOfStar(worldSeed, view.id[i])
    for (let k = 0; k < spec.planets.length; k++) {
      const p = spec.planets[k]
      planetAnchorInto(anchor, starX, starY, camera.zoom, p, systemTime)
      const distance = Math.hypot(anchor.x - sx, anchor.y - sy)
      if (distance <= planetPickReachPx(p.radiusEarth) && distance < bestDistance) {
        bestDistance = distance
        best = { kind: 'planet', starIndex: i, starId: view.id[i], planetIndex: k }
      }
    }
  }
  return best
}
