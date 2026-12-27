import { clamp } from '../base/math'
import { MARK, MARKS, MOMENT, WHERE, type Cause, type Mark } from './hurt.constants'

/* What one sees on him: how large each mark is, 0 to 1. */
export interface Marked { readonly marks: Record<Mark, number> }

const whole = (): Record<Mark, number> => ({ glass: 0, sleeve: 0, leg: 0 })

/* What blows have left on him, 0 to 1 each. There is no other number of how he is. */
export class Hurts implements Marked {
  readonly marks = whole()
  /* A mark on every place, or one struck again where it could get no worse: he goes down. */
  down = false
  /* He was just made whole: 1, and then less until it is forgotten. */
  well = 0
  /* What struck him last, and how many seconds ago. */
  cause: Cause = 'fall'
  since = Infinity
  calm = false
  /* What goes from him as he is made whole. */
  private readonly going: Marked = { marks: whole() }

  get any(): boolean {
    return MARKS.some((k) => this.marks[k] > 0)
  }

  /* One that does not go by itself. */
  get lasting(): boolean {
    return MARKS.some((k) => this.marks[k] >= MARK.small)
  }

  /* It has only just happened. */
  get fresh(): boolean {
    return this.any && this.since < MARK.fresh
  }

  /* He is thrown together by it, 1 at once and 0 in a moment. */
  get flinch(): number {
    return clamp(1 - this.since / MOMENT.flinch)
  }

  /* As he is drawn: while the light goes up over him, what it has not come to is still there. */
  get seen(): Marked {
    return this.well > 0 && !this.any ? this.going : this
  }

  /* How far up him the light has come that makes him whole, 0 at his soles and 1 over his head. */
  get rises(): number {
    return ((1 - this.well) * MARK.glad) / MOMENT.rises
  }

  /* `much`: 0 to 1. False where it is still the blow before. The same again makes the same mark worse. */
  struck(cause: Cause, much: number): boolean {
    if (this.down || this.since < MARK.apart) {
      return false
    }
    this.since = 0
    this.cause = cause
    const at = WHERE[cause]
    const was = this.marks[at]
    this.marks[at] = clamp(was + much)
    this.down = was >= 1 || MARKS.every((k) => this.marks[k] > 0)
    return true
  }

  /* All of it, at once; for a moment one sees it go. */
  mend(): void {
    if (this.any) {
      this.well = 1
      Object.assign(this.going.marks, this.marks)
    }
    this.clear()
  }

  /* As if nothing had ever struck him. */
  forget(): void {
    this.well = 0
    this.clear()
  }

  private clear(): void {
    Object.assign(this.marks, whole())
    this.down = false
    this.since = Infinity
  }

  /* The small ones go by themselves. */
  step(dt: number): void {
    this.since += dt
    this.well = Math.max(0, this.well - dt / MARK.glad)
    for (const k of MARKS) {
      if (this.marks[k] < MARK.small) {
        this.marks[k] = Math.max(0, this.marks[k] - (dt * MARK.small) / MARK.fades)
      }
      if (this.rises > MOMENT.up[k]) {
        this.going.marks[k] = 0
      }
    }
  }
}
