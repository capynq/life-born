import type { Box, Spot } from '../plans/plan'
import { DOOR } from './faults.constants'

/* A slab that is stuck in its way: it goes up into the wall while his line draws at it, sinks back when that lets go, and once it is all the way up, or has its cell, it stays there for good. */
export class StuckDoor {
  /* How far it is up, 0 to 1. */
  f = 0
  /* Its cell is in: it goes by itself. */
  fed = false
  private drawn = false

  constructor(readonly box: Box, public open: boolean) {
    this.f = open ? 1 : 0
  }

  /* What his hook bites on this side of it, or null once it needs no more help. */
  get grip(): Spot | null {
    const { box: { x0, y0, y1 }, f, open, fed } = this
    return open || fed ? null : { x: x0 - 2, y: y1 - DOOR.grip - f * (y1 - y0 - DOOR.grip) }
  }

  /* His line draws at it in this step. */
  draws(dt: number, eager: boolean): void {
    this.drawn = true
    this.f += (dt / DOOR.drags) * (eager ? DOOR.eager : 1)
  }

  /* True in the one step in which it is wholly up. */
  step(dt: number): boolean {
    if (this.open) {
      return false
    }
    this.f = this.fed ? this.f + dt / DOOR.slides : this.drawn ? this.f : Math.max(0, this.f - dt / DOOR.sinks)
    this.drawn = false
    this.open = this.f >= 1
    this.f = Math.min(1, this.f)
    return this.open
  }
}
