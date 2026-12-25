import { LOADS, type Load } from './carry.constants'
import type { Carry } from './carry'
import type { StationKept } from '../kept'

export interface Lies { load: Load; x: number; y: number }

const FIXED = ['chart', 'fuel', 'iron'] as const

/* What still lies there for him to take, looked over once a step. */
export class Lying {
  readonly all: Lies[] = []

  constructor(private readonly kept: StationKept, private readonly carry: Carry) {}

  see(t: number): void {
    const { all, kept, carry } = this
    all.length = 0
    for (const load of FIXED) {
      if (!kept.got.includes(load) && !carry.has(load)) {
        const { x, y } = LOADS[load]
        all.push({ load, x, y: y + (load === 'chart' ? 0 : Math.sin(t * 0.5 + x) * 3) })
      }
    }
    if (kept.small !== null && !carry.has('small')) {
      all.push({ load: 'small', ...kept.small })
    }
  }

  /* The nearest to a place that is nearer than `r`. */
  near(at: { x: number; y: number }, r: number): Lies | null {
    let best: Lies | null = null
    let least = r
    for (const k of this.all) {
      const d = Math.hypot(k.x - at.x, k.y - at.y)
      if (d < least) {
        least = d
        best = k
      }
    }
    return best
  }

  has(load: Load): boolean {
    return this.all.some((k) => k.load === load)
  }
}
