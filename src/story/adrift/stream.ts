import { clamp, hash, smooth, turnTo, wrap } from '../base/math'
import type { Screen } from '../base/screen'
import { STREAM } from './adrift.constants'

/* Threads of light that flow past a ship without an engine: one sees what carries her, and where to. */
export class Stream {
  private gone = 0

  /* With `calm` the threads hang still and only show the way. */
  constructor(private way: number, private readonly calm: boolean) {}

  /* `way` is the bearing it is to flow to, null when it keeps its own; `fast` in shares of the picture's height a second. */
  step(dt: number, way: number | null, fast: number): void {
    this.gone += this.calm ? 0 : dt * fast
    if (way !== null) {
      this.way += turnTo(this.way, way) * Math.min(1, dt * STREAM.turns)
    }
  }

  /* About her place on the picture; `k` 0 to 1 is how much of it is there. */
  paint(s: Screen, x: number, y: number, k: number): void {
    if (k < 0.02) {
      return
    }
    const c = Math.cos(this.way)
    const n = Math.sin(this.way)
    const long = STREAM.along * s.h
    for (let q = 0; q < STREAM.threads; q++) {
      const quick = 0.6 + 0.8 * hash(q, 71)
      const a = wrap(hash(q, 72) * long + this.gone * s.h * quick, long) - long / 2
      const out = hash(q, 73) + hash(q, 74) - 1
      const b = out * Math.abs(out) ** 0.4 * STREAM.aside * s.h + Math.sin(a * 0.012 + q) * STREAM.bend * s.h
      const near = 1 - Math.abs(out)
      const light = k * STREAM.bright * near * smooth(0, 0.3, 1 - Math.abs(a) / (long / 2)) * (0.5 + 0.5 * hash(q, 75))
      if (light < 0.02) {
        continue
      }
      const steps = Math.round(STREAM.long * quick * (0.4 + 0.6 * near) * clamp(s.h / 450, 0.7, 1.6))
      for (let d = 0; d < steps; d++) {
        s.add(x + c * (a - d) - n * b, y + n * (a - d) + c * b, 165, 195, 255, light * (1 - d / steps))
      }
    }
  }
}
