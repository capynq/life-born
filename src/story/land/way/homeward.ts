import { FORE } from '../ground/ground.constants'
import type { Cell } from '../here'
import { PUSHES, ROUND } from '../land.constants'

interface Push {
  x: number
  y: number
}

const anew = (now: number, was: number): boolean => now !== 0 && Math.sign(now) !== Math.sign(was)

/* Whether he is on his way home: sent there, or because he goes on pushing against her where she stands in his way. */
export class Homeward {
  on = false
  private s = 0
  /* The keys held so far, of the push or of the way home: one pressed anew ends either, a held one neither. Null until the first step of a way home. */
  private by: Push | null = null

  send(): void {
    this.on = true
    this.by = null
  }

  stop(): void {
    this.on = false
    this.by = null
    this.s = 0
  }

  /* The keys of this step. True once, in the moment pushing against her becomes going home. */
  push(dt: number, keys: boolean, { x, y }: Push, him: Cell, her: Cell): boolean {
    const fresh = this.by !== null && (anew(x, this.by.x) || anew(y, this.by.y))
    if (this.on) {
      if (fresh) {
        this.stop()
      } else {
        this.by = { x, y }
      }
      return false
    }
    this.s = keys && against(x, y, him, her, this.s > 0 && !fresh) ? this.s + dt : 0
    this.by = { x, y }
    if (this.s < PUSHES.s) {
      return false
    }
    this.on = true
    this.s = 0
    return true
  }
}

/* The key points into her hull, wherever along it he meets her; a push once begun goes on while it slides him round her. */
function against(x: number, y: number, him: Cell, her: Cell, begun: boolean): boolean {
  const dx = her.col - him.col
  const dy = (her.row - him.row) / FORE
  const d = Math.hypot(dx, dy)
  const meets = d > ROUND.r - PUSHES.slack / 2 && x * dx + y * dy > 0 && Math.abs(x * dy - y * dx) < ROUND.r
  return d < ROUND.r + PUSHES.slack && (begun || meets)
}
