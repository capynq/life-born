import { SPELLS } from './wish.constants'
import type { WishId } from './wishes'

/* What the wishes that have no end of their own are over by. */
export class Spells {
  /* What was read when he began to wish to look about; null while he does not. */
  private from: number | null = null
  private away = 0

  /* He read something new since. */
  looked = false

  /* He flew elsewhere: it does not call him any more until he is near it again. */
  get passed(): boolean {
    return this.away > SPELLS.away
  }

  /* `reads`: all that was read so far; `off`: he flies, and is not near what stands at this star. */
  step(dt: number, id: WishId | null, reads: number, near: boolean, off: boolean): void {
    if (id === 'look') {
      this.from ??= reads
      this.looked = reads > this.from
    } else if (this.from !== null) {
      this.from = null
      this.looked = false
    }
    if (near) {
      this.away = 0
    } else if (off && (this.passed || id === 'station' || id === 'yard')) {
      this.away += dt
    }
  }
}
