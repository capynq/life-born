import { cloud } from '../../view/puff'
import { STREAM } from '../aboard.constants'

const { block, rows } = STREAM

/* The clouds over a sleeper, long and streaming: read a few cells apart, two lines of them kept for the rows between. */
export class Stream {
  up = new Float32Array(0)
  low = new Float32Array(0)
  /* What the lower line was read for: it is the upper one of the next rows. */
  private had = ''
  private drift = 4000
  private long = 0

  step(dt: number, asleep: boolean): void {
    const ease = Math.min(1, dt * 0.8)
    this.long += ((asleep ? 1 : 0) - this.long) * ease
    this.drift += dt * (STREAM.still + (STREAM.asleep - STREAM.still) * this.long)
  }

  /* Makes ready the two lines about a row of the ground, `left` its first column on the screen. */
  lines(w: number, left: number, row: number): void {
    const n = Math.ceil(w / block) + 2
    if (this.up.length !== n) {
      this.up = new Float32Array(n)
      this.low = new Float32Array(n)
    }
    if (this.had === `${row}|${left}|${this.drift}`) {
      ;[this.up, this.low] = [this.low, this.up]
    } else {
      this.read(this.up, left, row)
    }
    this.read(this.low, left, row + rows)
    this.had = `${row + rows}|${left}|${this.drift}`
  }

  private read(out: Float32Array, left: number, row: number): void {
    const { drift } = this
    const y = row * 0.34 + 4000
    for (let k = 0; k < out.length; k++) {
      const x = (left + k * block) * STREAM.long + 4000
      out[k] = cloud(x - drift, y + x * 0.12) * 0.64 + cloud(x * 2.3 - drift * 1.7, y * 1.9) * 0.36
    }
  }
}
