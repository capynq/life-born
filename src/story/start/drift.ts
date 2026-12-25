import { mix, smooth } from '../base/math'
import type { Matter } from '../sky/matter'
import type { SkyView } from '../sky/view'
import { VIEW } from './start.constants'

const near = (d: number): number => d - Math.round(d)

/* Where the run-up looks: the whole universe first, then slowly nearer to where its light gathers. */
export class DriftView implements SkyView {
  u = 0
  v = 0
  box = 1
  private toU = 0
  private toV = 0
  private speed = 0
  private due = 0

  constructor(private readonly matter: Matter) {}

  /* The bearing on the picture of where it goes, null when it is as good as there. */
  get way(): number | null {
    const x = near(this.toU - this.u) * this.box
    const y = near(this.toV - this.v) * this.box
    return this.speed === 0 || Math.hypot(x, y) < 3 ? null : Math.atan2(y, x)
  }

  fit(w: number): void {
    this.box = Math.max(this.box, w * VIEW.whole)
  }

  step(dt: number, w: number, age: number): void {
    const f = smooth(VIEW.from, VIEW.to, age)
    const to = w * VIEW.whole * Math.pow(VIEW.nearer, f)
    this.box *= Math.pow(Math.max(1, to / this.box), Math.min(1, dt * VIEW.eager))
    if (age < VIEW.from) {
      return
    }
    this.due -= dt
    if (this.due <= 0) {
      this.due = VIEW.heartEveryS
      const heart = this.matter.heart(this)
      if (heart !== null) {
        this.toU = heart.u
        this.toV = heart.v
      }
    }
    this.speed = mix(this.speed, VIEW.follows * smooth(VIEW.from, VIEW.from + 60, age), Math.min(1, dt))
    this.u += near(this.toU - this.u) * Math.min(1, dt * this.speed)
    this.v += near(this.toV - this.v) * Math.min(1, dt * this.speed)
  }
}
