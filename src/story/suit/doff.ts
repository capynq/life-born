import { clamp } from '../base/math'
import type { Hands } from '../hands/hands'
import { ARM } from '../hands/hands.constants'
import { reachOf } from '../hands/press/reach'
import type { Reach, Spot } from '../hands/weld/seam'
import { NAY } from '../land/pilot/pilot.constants'
import { DOFFS } from './suit.constants'
import { sheds } from './wear'

/* E held with nothing else for his hands, or the left button held on himself, takes the mask off his face, and no press does it by mistake: one let go too soon is a shake of his head, and a pointer that moves pulls him to a leap instead. */
export class Doff {
  private s: number | null = null
  /* Where the button took hold of him; null while it is E that is down. */
  private from: Spot | null = null

  /* How far the hold has come, 0 to 1. */
  get share(): number {
    return this.s === null ? 0 : clamp(this.s / DOFFS.holds)
  }

  /* What is held for it. */
  get key(): 'e' | 'left' {
    return this.from === null ? 'e' : 'left'
  }

  clear(): void {
    this.s = this.from = null
  }

  /* The button went down on himself. */
  grabs({ x, y }: Spot): void {
    this.s = 0
    this.from = { x, y }
  }

  /* The button has him, bent for a leap that has not begun. In the air nothing takes it off. */
  rides(dt: number, h: Hands, reach: Reach | null): void {
    if (reach === null || this.from === null) {
      this.clear()
    } else {
      this.counts(dt, h, { ...reach, pressed: false }, false)
    }
    h.gear.suit.doffs = this.share
  }

  /* `did`: E has just done something else. His hand goes to the mask meanwhile. */
  step(dt: number, h: Hands, reach: Reach, did: boolean): void {
    this.counts(dt, h, reach, did)
    h.gear.suit.doffs = this.share
  }

  /* The pointer is no more where it took hold of him, or what he stands before would have E. */
  private isElse(h: Hands, { x, y }: Reach): boolean {
    const { from } = this
    return from === null ? reachOf(h) !== null : Math.hypot(x - from.x, y - from.y) >= ARM.still
  }

  private counts(dt: number, h: Hands, reach: Reach, did: boolean): void {
    if (reach.pressed) {
      this.s = 0
      this.from = null
    }
    const off = this.s !== null && !h.busy && !did && h.errand === null && !h.homeward ? sheds(h) : null
    if (off === null || this.isElse(h, reach)) {
      this.clear()
      return
    }
    this.s = reach.pressed ? 0 : (this.s ?? 0) + dt
    if (!(this.from === null ? reach.hand : reach.held)) {
      this.clear()
      h.bench.pilot.nay = NAY.s
    } else if (this.s >= DOFFS.holds) {
      this.clear()
      off()
    }
  }
}
