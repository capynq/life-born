import { Kind } from '../sim/bodies'
import type { Camera } from './camera'

export interface PickView {
  count: number
  id: ArrayLike<number>
  kind: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  radius: ArrayLike<number>
}

const PICK_RADIUS_PAD_PX = 2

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

export function pickBody(view: PickView, camera: Camera, sx: number, sy: number, maxDistPx = 6): number {
  let best = -1
  let bestPriority = -1
  let bestDistance = Number.POSITIVE_INFINITY
  for (let i = 0; i < view.count; i++) {
    const priority = priorityOf(view.kind[i])
    if (priority < 0) {
      continue
    }
    const distance = Math.hypot(camera.worldToScreenX(view.x[i]) - sx, camera.worldToScreenY(view.y[i]) - sy)
    const reach = Math.max(maxDistPx, view.radius[i] * camera.zoom + PICK_RADIUS_PAD_PX)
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
