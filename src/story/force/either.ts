import { HELD_S } from '../base/press.constants'
import type { Press } from './use'

interface Choice {
  short(): void
  long(): void
}

/* A press of the button that may mean either of two things: let go soon it is the first, held it is the second. */
export class Either {
  private choice: Choice | null = null
  private s = 0

  wait(short: () => void, long: () => void): void {
    this.choice = { short, long }
    this.s = 0
  }

  /* `away`: the pointer was drawn off, which is the first as well, and so are the keys that walk him. */
  step(dt: number, press: Press, away: boolean): void {
    const { choice } = this
    if (choice === null) {
      return
    }
    const walks = press.wx !== 0 || press.wy !== 0
    const short = !press.held || away || walks
    this.s += dt
    if (short || this.s >= HELD_S) {
      this.choice = null
      const meant = short ? choice.short : choice.long
      meant()
    }
  }

  clear(): void {
    this.choice = null
  }
}
