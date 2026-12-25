import { clamp, smooth } from '../base/math'
import type { Screen } from '../base/screen'
import { GOLD, SPARK, TAIL } from './grow.constants'

interface At {
  x: number
  y: number
}

/* A find goes into her as a spark, and what it filled is seen for a while. Places are cells of the screen, asked for anew at every picture. */
export class Sparks {
  private readonly flying: { from: () => At; t: number }[] = []
  private left = 0

  /* How many are still on their way. */
  get count(): number {
    return this.flying.length
  }

  /* How clearly the sockets are seen, and how newly one was filled. */
  get show(): number {
    return clamp(this.left / SPARK.fades)
  }

  get hot(): number {
    return clamp((this.left - SPARK.shows + 0.8) / 0.8)
  }

  /* `n` finds were made at once at a place. */
  send(from: () => At, n: number): void {
    for (let k = 0; k < n; k++) {
      this.flying.push({ from, t: -(this.flying.length * SPARK.next) / SPARK.lasts })
    }
  }

  clear(): void {
    this.flying.length = 0
    this.left = 0
  }

  step(dt: number): void {
    this.left = Math.max(0, this.left - dt)
    for (let n = this.flying.length - 1; n >= 0; n--) {
      const k = this.flying[n]
      k.t += dt / SPARK.lasts
      if (k.t >= 1) {
        this.flying.splice(n, 1)
        this.left = SPARK.shows
      }
    }
  }

  paint(p: Screen, to: At): void {
    for (const k of this.flying) {
      if (k.t < 0) {
        continue
      }
      const from = k.from()
      for (let q = TAIL; q >= 0; q--) {
        const f = smooth(0, 1, clamp(k.t - q * 0.018))
        const x = from.x + (to.x - from.x) * f
        const y = from.y + (to.y - from.y) * f - Math.sin(f * Math.PI) * SPARK.rises
        p.add(Math.round(x), Math.round(y), ...GOLD, 1 - q / (TAIL + 1))
        if (q === 0) {
          p.disc(x, y, 1, [255, 252, 230])
          p.glow(x, y, 12, GOLD, 0.9, 5)
        }
      }
    }
  }
}
