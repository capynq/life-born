import { fateScale, type Fate } from '../features/fate'
import type { ViewPose } from '../render/camera'
import { nearImage } from '../render/period'
import { CRUNCH_PULLBACK, RIP_RIDE_S, RIP_ZOOM_EXPONENT, finaleEnd, finaleStart } from './finaleTiming'
import type { RipFrame } from './ripFrame'

function smooth(p: number): number {
  const c = Math.min(1, Math.max(0, p))
  return c * c * (3 - 2 * c)
}

/* Where the camera goes in the last stretch of a fate, once the player has left it alone. The crunch eases the zoom back toward the whole box while the stars draw in; the rip, after its ride, frames the torn galaxy's members (RipFrame), or with no galaxy holds one comoving place and backs off at half the pace of the expansion, then at the full pace as the end nears. */
export class FinaleGuide {
  private base: ViewPose | null = null
  private scale = 1

  constructor(
    private readonly fate: Fate,
    private readonly torn: RipFrame | null = null,
  ) {}

  pose(t: number, current: ViewPose, period = 0): ViewPose | null {
    const pose = this.fate === 'crunch' ? this.crunch(t, current) : this.fate === 'rip' ? this.rip(t, current) : null
    return pose === null || !(period > 0) ? pose : { x: nearImage(pose.x, current.x, period), y: nearImage(pose.y, current.y, period), zoom: pose.zoom }
  }

  private crunch(t: number, current: ViewPose): ViewPose | null {
    const from = finaleStart(this.fate)
    const end = finaleEnd(this.fate)
    if (from === null || end === null || t < from) {
      return null
    }
    this.base ??= current
    const progress = smooth((t - from) / (end - from))
    return { x: this.base.x, y: this.base.y, zoom: this.base.zoom * CRUNCH_PULLBACK ** progress }
  }

  private rip(t: number, current: ViewPose): ViewPose | null {
    const from = finaleStart(this.fate)
    const end = finaleEnd(this.fate)
    if (from === null || end === null || t < from + RIP_RIDE_S) {
      return null
    }
    if (this.torn !== null) {
      return this.torn.pose(Math.min(t, end), current)
    }
    if (this.base === null) {
      this.base = current
      this.scale = fateScale(this.fate, t)
    }
    const grow = fateScale(this.fate, t) / this.scale
    const exponent = RIP_ZOOM_EXPONENT + (1 - RIP_ZOOM_EXPONENT) * smooth((t - from) / (end - from))
    return { x: this.base.x * grow, y: this.base.y * grow, zoom: this.base.zoom * grow ** -exponent }
  }
}
