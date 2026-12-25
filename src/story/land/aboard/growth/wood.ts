import { clamp, smooth } from '../../../base/math'
import { WOOD } from '../aboard.constants'
import { ORDERS } from '../ages/ages.constants'
import { Growth } from './growth'

/* The wood: from where life began outward, bushes first, each tree in its own time; when it is old some fall and others come up in their place. */
export class Wood extends Growth {
  private t = 0

  constructor(share: number, private readonly stages: number) {
    super(share)
    this.lay(0)
  }

  step(dt: number, asleep: boolean, old: number): void {
    this.t += dt
    this.front = Math.min(1, this.front + dt / (asleep ? WOOD.asleep : WOOD.awake))
    this.lay(old)
  }

  private lay(old: number): void {
    const { t } = this
    for (let q = 0; q < ORDERS; q++) {
      const s = clamp((this.front * (1 + WOOD.each) - q / ORDERS) / WOOD.each)
      const falls = Math.max(0, Math.sin(q * 1.7 + t * 0.41) * Math.sin(q * 0.61 - t * 0.23) - WOOD.falls) / (1 - WOOD.falls)
      const gone = Math.round(falls * WOOD.most * old)
      this.lives[q] = s > 0 ? 1 : 0
      this.stage[q] = Math.max(0, Math.floor(smooth(0, 1, s) * (this.stages - 0.001)) - gone)
    }
  }
}
