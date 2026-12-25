import { clamp, smooth } from '../../../base/math'
import { WOOD } from '../aboard.constants'
import { ORDERS } from '../ages/ages.constants'

/* How far the wood has come over the land: from where life began outward, bushes first, each tree in its own time. It only runs while the sim says that the land lives. */
export class Growth {
  /* The stage of the wood at each of the orders, and whether the land there is its own yet. */
  readonly stage = new Uint8Array(ORDERS)
  readonly lives = new Uint8Array(ORDERS)
  private front = 0
  private t = 0

  /* `share` 1: it stood there before. */
  put(share: number, stages: number): void {
    this.front = share
    this.lay(stages, 0)
  }

  get grown(): boolean {
    return this.front >= 1
  }

  /* `old` is how long a sleep has lasted, 0 to 1: then some fall and others come up in their place. */
  step(dt: number, asleep: boolean, stages: number, old: number): void {
    this.t += dt
    if (stages > 1) {
      this.front = Math.min(1, this.front + dt / (asleep ? WOOD.asleep : WOOD.awake))
    }
    this.lay(stages, old)
  }

  private lay(stages: number, old: number): void {
    const { t } = this
    for (let q = 0; q < ORDERS; q++) {
      const s = clamp((this.front * (1 + WOOD.each) - q / ORDERS) / WOOD.each)
      const falls = Math.max(0, Math.sin(q * 1.7 + t * 0.41) * Math.sin(q * 0.61 - t * 0.23) - WOOD.falls) / (1 - WOOD.falls)
      const gone = Math.round(falls * WOOD.most * old)
      this.lives[q] = stages > 1 && s > 0 ? 1 : 0
      this.stage[q] = Math.max(0, Math.floor(smooth(0, 1, s) * (stages - 0.001)) - gone)
    }
  }
}
