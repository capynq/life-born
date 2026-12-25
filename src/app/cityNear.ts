import type { CloserView } from '../render/closer/frame'
import { NEAR_GLIDE_MS, NEAR_TIMES } from './citySurface.constants'
import { glideDepth, type CityPose } from './citySurfaceRules'

const ease = (t: number): number => t * t * (3 - 2 * t)

/* The last step into a city (LB-149): once it fills the view, one more notch goes on to the streets under the pointer at a whole multiple of the scale, and one notch out comes back. It never rests between the two, so a city pixel is always a whole number of device pixels. */
export class CityNear {
  private at = 0
  private goal = 0
  private x = 0
  private y = 0

  get near(): number {
    return this.at
  }

  /* A notch of the wheel over a point of the view (CSS pixels); `whole` when the city fills the view. True when the notch was this step's. */
  wheel(x: number, y: number, factor: number, whole: boolean): boolean {
    if (this.at === 0 && this.goal === 0) {
      if (!whole || factor <= 1) {
        return false
      }
      this.x = x
      this.y = y
    }
    if (factor !== 1) {
      this.goal = factor > 1 ? 1 : 0
    }
    return true
  }

  goOut(): void {
    this.goal = 0
  }

  reset(): void {
    this.at = 0
    this.goal = 0
  }

  step(dtMs: number): void {
    this.at = glideDepth(this.at, this.goal, dtMs, NEAR_GLIDE_MS)
  }

  /* Grows a pose about the point it was entered at. */
  apply(pose: CityPose, view: CloserView): void {
    if (this.at === 0) {
      return
    }
    const times = Math.pow(NEAR_TIMES, ease(this.at))
    const snap = (v: number): number => (this.at === 1 ? Math.min(0, Math.round(v * view.dpr) / view.dpr) : v)
    pose.scale *= times
    pose.left = snap(this.x - (this.x - pose.left) * times)
    pose.top = snap(this.y - (this.y - pose.top) * times)
  }
}
