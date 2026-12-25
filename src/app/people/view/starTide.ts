import type { StarCount } from '../../civTimeline'
import { TIDE_MS } from './peopleState.constants'

interface Turn {
  delta: number
  /* Until when it is news. */
  till: number
}

const NONE: Turn = { delta: 0, till: Number.NEGATIVE_INFINITY }

/* The stars the people on the card won or lost a moment ago: the arrow beside their count, the state that says so and the key to the star they lost all go by this one, so none of them outlives the others. More of the same goes on with it; the other way waits until this one had its time. What happened before they came onto the card is no news. */
export class StarTide {
  private civ = -1
  private heard = -1
  private now = NONE
  private next = NONE

  of(civ: number, count: StarCount | null, at: number): number {
    const fresh = count !== null && count.at !== this.heard
    if (count !== null) {
      this.heard = count.at
    }
    if (civ !== this.civ) {
      this.civ = civ
      this.now = NONE
      this.next = NONE
      return 0
    }
    if (fresh && count.delta !== 0) {
      const turn = { delta: count.delta, till: at + TIDE_MS }
      const same = at >= this.now.till || Math.sign(turn.delta) === Math.sign(this.now.delta)
      this.now = same ? turn : this.now
      this.next = same ? NONE : turn
    }
    if (at >= this.now.till && this.next !== NONE) {
      this.now = { delta: this.next.delta, till: at + TIDE_MS }
      this.next = NONE
    }
    return at < this.now.till ? this.now.delta : 0
  }
}
