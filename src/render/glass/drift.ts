import { LOOK_ON } from './glass.constants'
import type { HeldStars } from './held'

interface Places {
  x: Float64Array
  y: Float64Array
  id: Int32Array
  n: number
}

const places = (size: number): Places => ({ x: new Float64Array(size), y: new Float64Array(size), id: new Int32Array(size), n: 0 })

/* How far the held stars moved on the ground's lattice since the last tick, in pixels, on average: what decides how much of the ground must settle on this one. */
export class Drift {
  private was = places(0)
  private now = places(0)
  private zoom = 0
  private last = 0

  /* `x` and `y` are where the world's origin falls on screen. A change of scale is no drift, since the whole ground settles then; when too few stars are found again, the last drift stands. */
  step(held: HeldStars, x: number, y: number, zoom: number): number {
    if (this.now.x.length < held.n) {
      this.now = places(Math.max(held.n, this.now.x.length * 2, 64))
    }
    const { was, now } = this
    const known = zoom === this.zoom ? was.n : 0
    let next = 0
    let sum = 0
    let found = 0
    for (let k = 0; k < held.n; k++) {
      const px = held.x[k] - x
      const py = held.y[k] - y
      const id = held.id[k]
      now.x[k] = px
      now.y[k] = py
      now.id[k] = id
      const end = Math.min(known, next + LOOK_ON)
      let j = next
      while (j < end && was.id[j] !== id) {
        j++
      }
      if (j < end) {
        sum += Math.hypot(px - was.x[j], py - was.y[j])
        found++
        next = j + 1
      }
    }
    now.n = held.n
    this.was = now
    this.now = was
    this.zoom = zoom
    if (found * 2 > held.n) {
      this.last = sum / found
    }
    return this.last
  }
}
