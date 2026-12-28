import { HOOP } from './ball.constants'

/* A hoop on the wall of the well: whatever comes through it, from above or from below, is a joy. */
export class Hoop {
  /* Seconds since then, and how often. */
  t = Infinity
  goals = 0
  /* It came from below. */
  up = false

  step(dt: number): void {
    this.t += dt
  }

  /* `was`: how high it was before. True as it goes through. */
  sees({ x, y }: { x: number; y: number }, was: number): boolean {
    if ((was - HOOP.y) * (y - HOOP.y) >= 0 || Math.abs(x - HOOP.x) > HOOP.wide - 1.5) {
      return false
    }
    this.t = 0
    this.up = y < was
    this.goals++
    return true
  }
}
