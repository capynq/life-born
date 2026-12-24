/* What a sweep needs of a frame. */
export interface SweptFrame {
  count: number
  id: ArrayLike<number>
}

/* Looks at one body; true when that was much work, after which the clock is read at once. */
export type Visit<F> = (frame: F, index: number) => boolean

const LOOK_EVERY = 16

/* A walk over every body of the universe, a slice a frame. The sim puts the last body where one is gone, so what stands at a place already passed may be one not seen yet: those places are looked at again at the end. A body that dies on the way may have been seen. */
export class FrameSweep<F extends SweptFrame> {
  private walked: number[] = []
  private next = 0

  begin(): void {
    this.walked = []
    this.next = 0
  }

  /* Goes on for at most `budgetMs`, and says whether the whole frame has been seen. */
  step(frame: F, visit: Visit<F>, budgetMs: number, now: () => number): boolean {
    const until = now() + budgetMs
    let left = LOOK_EVERY
    const look = (i: number): boolean => {
      this.walked[i] = frame.id[i]
      left = visit(frame, i) ? 0 : left - 1
      if (left > 0) {
        return true
      }
      left = LOOK_EVERY
      return now() < until
    }
    while (this.next < frame.count) {
      if (!look(this.next++)) {
        return false
      }
    }
    for (let i = 0; i < frame.count; i++) {
      if (this.walked[i] !== frame.id[i] && !look(i)) {
        return false
      }
    }
    return true
  }
}
