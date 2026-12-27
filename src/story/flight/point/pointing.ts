import { clamp } from '../../base/math'
import { POINTING } from './pointing.constants'

/* Where he points: with the mouse as soon as it is moved, whatever the settings say of its buttons and whichever way the keys walk him, and else the way he looks. Every tool asks here. */
export class Pointing {
  private readonly from = { x: 0, y: 0 }
  private known = false
  private led = false
  /* When it last moved, when it was last moved on purpose, and when something was last held up with it, in seconds. */
  private moved = -Infinity
  private last = -Infinity
  private aims = -Infinity
  private aiming = false

  constructor(private readonly now: () => number = () => performance.now() / 1000) {}

  /* The mouse is at a place of the picture. */
  to(x: number, y: number): void {
    const { from } = this
    const now = this.now()
    const off = Math.hypot(x - from.x, y - from.y)
    if (!this.known || (!this.on && now - this.moved > POINTING.rest && off <= POINTING.off)) {
      this.known = true
      Object.assign(from, { x, y })
    } else if (this.on ? off >= 1 : off > POINTING.off) {
      this.led = true
      this.last = now
      Object.assign(from, { x, y })
    }
    this.moved = now
  }

  /* It leads. */
  get on(): boolean {
    return this.led && (this.aiming || this.now() - this.last < POINTING.lasts)
  }

  /* Whether something is held up with it: it leads for as long as that is, and no press keeps it for later. */
  aimed(held: boolean): void {
    this.aiming = held && this.on
    if (this.aiming) {
      this.aims = this.now()
    }
  }

  /* A press points too, though the mouse did not move. */
  presses(): void {
    this.led = true
    this.last = this.now()
  }

  ends(): void {
    this.led = false
    this.known = false
    this.aiming = false
  }

  /* How much of the cross is seen, 0 to 1. */
  get shows(): number {
    return this.led ? clamp(1 - (this.now() - Math.max(this.last + POINTING.lasts, this.aims)) / POINTING.fades) : 0
  }
}
