import { mix, smooth } from '../base/math'
import { half, type SkyView } from '../sky/view'
import type { Haze } from './wait/haze'
import { VIEW } from './start.constants'

/* Where one looks at the young universe from while she drifts: the whole of it in the burst, then so that its thickest light stands beside her. */
export class DriftView implements SkyView {
  u = 0
  v = 0
  box = 1
  private speed = 0

  constructor(private readonly haze: Haze) {}

  fit(w: number): void {
    this.box = Math.max(this.box, w * VIEW.whole)
  }

  /* `near` is how much larger she is than at first, `leaves` 0 to 1 how far the view is on its way to her star. */
  step(dt: number, w: number, h: number, since: number, near: number, leaves: number): void {
    const drifts = Math.max(VIEW.whole, VIEW.drifts * near ** VIEW.leans)
    const to = w * mix(mix(VIEW.whole, drifts, smooth(VIEW.from, VIEW.to, since)), VIEW.whole * VIEW.nearer, leaves)
    this.box *= (to / this.box) ** Math.min(1, dt * (since < VIEW.to ? VIEW.eager : 8))
    const { haze } = this
    this.speed = mix(this.speed, VIEW.follows * smooth(VIEW.from, VIEW.to, since) * (1 - leaves), Math.min(1, dt))
    const f = Math.min(1, dt * this.speed)
    this.u += half(haze.u - (VIEW.aside.x * w) / this.box - this.u) * f
    this.v += half(haze.v - (VIEW.aside.y * h) / this.box - this.v) * f
  }
}
