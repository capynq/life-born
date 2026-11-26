import type { ViewPose } from '../render/camera'
import { GALAXY_FRAME_FRACTION } from '../render/framing'
import { nearImage } from '../render/period'

export const RIP_BLEND_S = 2.5
export const RIP_FRAME_SHARE = 0.85
const MIN_SEEN = 3

/* Where the bodies were drawn this tick, and the view they are framed in. */
export interface RipView {
  drawn(): { count: number; id: ArrayLike<number>; x: ArrayLike<number>; y: ArrayLike<number> } | null
  period(): number
  viewMin(): number
}

function smooth(p: number): number {
  const c = Math.min(1, Math.max(0, p))
  return c * c * (3 - 2 * c)
}

/* The Big Rip's framing of one galaxy as it is torn: the members latched at the start of the finale, their centroid followed exactly, and the zoom backed off so RIP_FRAME_SHARE of them stay inside the galaxy frame as they spread, never zooming back in. The pose it takes over is blended out over RIP_BLEND_S game-s, so the hand-over from the ride does not jump; after that the pose depends only on where the members are drawn, so it holds still once they do (after the end, LB-46). */
export class RipFrame {
  private readonly members: ReadonlySet<number>
  private at = new Float64Array(0)
  private spread = new Float64Array(0)
  private hold = Number.POSITIVE_INFINITY
  private start: { t: number; dx: number; dy: number; zoomRatio: number } | null = null
  private ref: { x: number; y: number } | null = null

  constructor(
    members: Iterable<number>,
    private readonly view: RipView,
  ) {
    this.members = new Set(members)
  }

  pose(t: number, current: ViewPose): ViewPose | null {
    const centre = this.centre(current)
    if (centre === null) {
      return null
    }
    const fit = (GALAXY_FRAME_FRACTION * this.view.viewMin()) / (2 * Math.max(centre.r, 1e-9))
    if (this.start === null) {
      this.hold = Math.min(current.zoom, fit)
      this.start = { t, dx: current.x - centre.x, dy: current.y - centre.y, zoomRatio: current.zoom / this.hold }
    } else {
      this.hold = Math.min(this.hold, fit)
    }
    const w = 1 - smooth((t - this.start.t) / RIP_BLEND_S)
    return { x: centre.x + this.start.dx * w, y: centre.y + this.start.dy * w, zoom: this.hold * this.start.zoomRatio ** w }
  }

  /* The members' centroid over their images nearest the last one, taken at its image nearest the camera (the box wrap may have moved the camera by a period), and the radius that holds RIP_FRAME_SHARE of them. */
  private centre(current: ViewPose): { x: number; y: number; r: number } | null {
    const drawn = this.view.drawn()
    if (drawn === null) {
      return null
    }
    const period = this.view.period()
    const ref = this.ref === null ? current : { x: nearImage(this.ref.x, current.x, period), y: nearImage(this.ref.y, current.y, period) }
    if (this.spread.length < drawn.count) {
      this.at = new Float64Array(drawn.count * 2)
      this.spread = new Float64Array(drawn.count)
    }
    const at = this.at
    let n = 0
    let sx = 0
    let sy = 0
    for (let i = 0; i < drawn.count; i++) {
      if (!this.members.has(drawn.id[i])) {
        continue
      }
      const x = nearImage(drawn.x[i], ref.x, period)
      const y = nearImage(drawn.y[i], ref.y, period)
      at[2 * n] = x
      at[2 * n + 1] = y
      sx += x
      sy += y
      n++
    }
    if (n < MIN_SEEN) {
      return null
    }
    const cx = sx / n
    const cy = sy / n
    const spread = this.spread.subarray(0, n)
    for (let k = 0; k < n; k++) {
      spread[k] = Math.hypot(at[2 * k] - cx, at[2 * k + 1] - cy)
    }
    spread.sort()
    this.ref = { x: cx, y: cy }
    return { x: cx, y: cy, r: spread[Math.min(n - 1, Math.floor(RIP_FRAME_SHARE * n))] }
  }
}
