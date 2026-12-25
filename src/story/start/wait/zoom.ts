import { clamp } from '../../base/math'
import { NEARER } from '../start.constants'

const LEAST = Math.log(NEARER.least)
const MOST = Math.log(NEARER.most)

/* How near one looks at her. The wheel moves it by shares, so that each notch does the same, and an end gives way a little before it holds. */
export class Zoom {
  private now = Math.log(NEARER.first)
  private to = this.now

  /* Her length as a share of the picture's height. */
  get share(): number {
    return Math.exp(this.now)
  }

  /* More than 0 draws the view back. */
  turn(notches: number): void {
    this.to = clamp(this.to - notches * NEARER.notch, LEAST - NEARER.over, MOST + NEARER.over)
  }

  step(dt: number): void {
    const held = clamp(this.to, LEAST, MOST)
    this.to = held + (this.to - held) * Math.exp(-dt * NEARER.back)
    const most = NEARER.fastest * dt
    this.now += clamp((this.to - this.now) * (1 - Math.exp(-dt * NEARER.eager)), -most, most)
  }
}
