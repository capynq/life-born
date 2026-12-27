import { hash } from '../../base/math'
import { FALL, LEFT } from './lock.constants'

interface Thing { y: number; vy: number; turn: number; lies: boolean }

/* What was left lying in the lock tells what it weighs there: it floats, falls and gives a little, and rises again. */
export class Loosened {
  readonly all: Thing[] = LEFT.map(({ y }) => ({ y, vy: 0, turn: 0, lies: false }))
  private t = 0

  step(dt: number, weighs: boolean, calm: boolean): void {
    this.t += dt
    this.all.forEach((one, k) => {
      const { y, floor, turnS } = LEFT[k]
      if (weighs) {
        this.falls(one, floor, dt)
        return
      }
      one.lies = false
      const to = y + (calm ? 0 : Math.sin(this.t * 0.7 + k * 2.1) * FALL.drifts)
      one.vy += ((to - one.y) * 1.6 - one.vy * 1.5) * dt
      one.vy = Math.max(-FALL.rises, one.vy)
      one.y += one.vy * dt
      one.turn += calm ? 0 : (dt * Math.PI * 2 * (hash(k, 3) > 0.5 ? 1 : -1)) / turnS
    })
  }

  private falls(one: Thing, floor: number, dt: number): void {
    if (one.lies) {
      return
    }
    one.vy += FALL.pull * dt
    one.y += one.vy * dt
    if (one.y < floor) {
      return
    }
    one.y = floor
    one.vy *= -FALL.gives
    one.turn = Math.round(one.turn / Math.PI) * Math.PI
    one.lies = Math.abs(one.vy) < 9
    one.vy = one.lies ? 0 : one.vy
  }
}
