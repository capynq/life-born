import { doneAt } from './lineWay'
import { SCAR_FROM, SCAR_STEPS } from './way.constants'

const stepOf = (harm: number): number => (harm > SCAR_FROM ? Math.ceil(harm * SCAR_STEPS) : 0)

/* The harm each region shows, deepening or healing evenly to what is known. A change too small to see is taken at once. */
export class ScarWay {
  shown = new Float32Array(0)
  private from = new Float32Array(0)
  private known = new Float32Array(0)
  private start = new Float64Array(0)
  private end = new Float64Array(0)
  moving = false

  settle(known: Float32Array): void {
    this.shown = known.slice()
    this.from = known.slice()
    this.known = known.slice()
    this.start = new Float64Array(known.length)
    this.end = new Float64Array(known.length).fill(-Infinity)
    this.moving = false
  }

  feed(known: Float32Array, now: number, span: number): void {
    this.known.set(known)
    for (let r = 0; r < known.length; r++) {
      const onItsWay = this.end[r] > now
      if (stepOf(known[r]) === stepOf(this.shown[r])) {
        this.shown[r] = known[r]
        this.end[r] = -Infinity
      } else {
        this.from[r] = this.shown[r]
        this.start[r] = now
        this.end[r] = onItsWay ? this.end[r] : now + span
        this.moving = true
      }
    }
  }

  step(now: number): void {
    if (!this.moving) {
      return
    }
    this.moving = false
    for (let r = 0; r < this.shown.length; r++) {
      if (this.end[r] > -Infinity) {
        const done = doneAt(this.start[r], this.end[r], now)
        this.shown[r] = this.from[r] + (this.known[r] - this.from[r]) * done
        this.end[r] = done < 1 ? this.end[r] : -Infinity
        this.moving ||= done < 1
      }
    }
  }
}
