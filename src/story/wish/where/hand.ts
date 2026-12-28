import { HAND } from '../wish.constants'
import type { WishId } from '../wishes'

/* A thing that is there to be had, and where; `off`: how far, 1 is as far as it calls him. */
export interface Calls {
  id: WishId
  x: number
  y: number
  off: number
}

interface Mover { x: number; y: number; vx: number; vy: number }

/* What he sees or passes just now, and would rather have than what is next in the order. Of two it is the one he goes toward, and it stays that one until he has gone toward the other for a while. */
export class AtHand {
  id: WishId | null = null
  private lost = 0
  private other = 0

  step(dt: number, calls: readonly Calls[], him: Mover, least: number): void {
    const now = calls.find((k) => k.id === this.id && k.off < HAND.holds)
    if (now === undefined && this.id !== null) {
      this.other = 0
      this.lost += dt
      if (this.lost > HAND.lost) {
        this.id = null
      }
      return
    }
    this.lost = 0
    const speed = Math.hypot(him.vx, him.vy)
    /* How much of his way leads there: 1 straight to it. */
    const way = ({ x, y }: Calls): number => (speed < least ? 0 : ((x - him.x) * him.vx + (y - him.y) * him.vy) / (speed * (Math.hypot(x - him.x, y - him.y) || 1)))
    const best = calls.filter((k) => k.off < 1).sort((a, b) => way(b) - way(a) || a.off - b.off)[0]
    if (best === undefined || best === now) {
      this.other = 0
      return
    }
    if (now === undefined) {
      this.id = best.id
      return
    }
    this.other = speed >= least && way(best) > way(now) + HAND.better ? this.other + dt : 0
    if (this.other > HAND.turns) {
      this.id = best.id
      this.other = 0
    }
  }

  leave(): void {
    this.id = null
    this.lost = this.other = 0
  }
}
