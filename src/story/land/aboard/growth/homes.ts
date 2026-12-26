import { HOMES } from '../aboard.constants'
import { ORDERS } from '../ages/ages.constants'
import { Growth } from './growth'

/* A village: its fire first, the way to the water, one house after the other, the fields. */
export class Homes extends Growth {
  constructor(share: number, living: boolean) {
    super(share)
    this.lives.fill(living ? 1 : 0)
    this.lay()
  }

  step(dt: number, asleep: boolean): void {
    this.front = Math.min(1, this.front + dt / (asleep ? HOMES.asleep : HOMES.awake))
    this.lay()
  }

  private lay(): void {
    for (let q = 0; q < ORDERS; q++) {
      this.stage[q] = this.front * ORDERS > q ? 1 : 0
    }
  }
}
