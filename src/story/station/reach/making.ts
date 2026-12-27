import { clamp } from '../../base/math'
import { SHOWS_S, WAKES_MS } from '../view/view.constants'

/* What stands there is painted stroke by stroke, so many milliseconds a frame, and comes out of the dark once all of it is there. */
export class Making {
  whole = false
  private fresh = true
  /* Her own time when it was all painted. */
  private seenAt: number | null = null

  constructor(private readonly steps: Generator<void>) {}

  work(ms: number): void {
    /* The frame it was made in has done enough. */
    if (this.fresh) {
      this.fresh = false
      return
    }
    const from = performance.now()
    while (!this.whole && performance.now() - from < ms) {
      this.whole = this.steps.next().done === true
    }
  }

  /* All of it, while the picture stands still and only waits for it: it is there at once. */
  *wakes(): Generator<void> {
    this.fresh = false
    while (!this.whole) {
      this.work(WAKES_MS)
      yield
    }
    this.seenAt = -Infinity
  }

  /* How much of it is seen at her time `t`. */
  seen(t: number): number {
    this.seenAt ??= t
    return clamp((t - this.seenAt) / SHOWS_S)
  }
}
