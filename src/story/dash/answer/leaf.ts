import type { Load } from '../../hands/things/load'
import type { Needs } from '../../flight/needs'
import { ANSWER } from './answer.constants'
import { firstOf, nextOf, type Asked } from './asks'

/* The one key opens a card and shuts it: first of what she lacks most. Pressed again soon after that, it goes on to the next, round and round, so that each can be had from wherever it began. */
export class Leaf {
  private last: Asked | null = null
  private s = Infinity

  step(dt: number): void {
    this.s += dt
  }

  /* `open`: what the key opened and still stands there. Null shuts it. */
  press(needs: Needs, open: Asked | null, bears: Load | null = null): Asked | null {
    if (open !== null) {
      this.last = open
      this.s = 0
      return null
    }
    return (this.s < ANSWER.again ? nextOf(needs, this.last, bears) ?? nextOf(needs, null, bears) : null) ?? firstOf(needs, bears)
  }
}
