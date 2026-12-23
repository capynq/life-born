import { Kind } from '../sim/bodies'
import { nearImage } from '../render/period'

export const TOUR_MIN_STARS_IN_VIEW = 3

export interface FramingFrame {
  count: number
  kind: ArrayLike<number>
  id: ArrayLike<number>
  x: ArrayLike<number>
  y: ArrayLike<number>
  period: number
}

export interface FramingCamera {
  x: number
  y: number
  viewW: number
  viewH: number
  readonly freeH?: number
  worldToScreenX(x: number): number
  worldToScreenY(y: number): number
}

/* How many of a galaxy's member stars sit inside the view, up to `enough`; positions go through the periodic image nearest the camera. */
export function starsInView(frame: FramingFrame, members: ReadonlySet<number>, camera: FramingCamera, enough: number = TOUR_MIN_STARS_IN_VIEW): number {
  let found = 0
  for (let i = 0; i < frame.count && found < enough; i++) {
    if (frame.kind[i] !== Kind.Star || !members.has(frame.id[i])) {
      continue
    }
    const sx = camera.worldToScreenX(nearImage(frame.x[i], camera.x, frame.period))
    const sy = camera.worldToScreenY(nearImage(frame.y[i], camera.y, frame.period))
    if (sx >= 0 && sx < camera.viewW && sy >= 0 && sy < (camera.freeH ?? camera.viewH)) {
      found++
    }
  }
  return found
}
