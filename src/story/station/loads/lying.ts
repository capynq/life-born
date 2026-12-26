import type { Plan } from '../plans/plan'
import type { Load } from './carry.constants'
import type { Carry } from './carry'
import type { StationKept } from '../kept'

export interface Lies { load: Load; x: number; y: number }

const ALL = ['chart', 'fuel', 'iron', 'tip'] as const

/* These do not float. */
const STILL = new Set<Load>(['chart', 'tip'])

/* What still lies there for him to take, looked over once a step. */
export class Lying {
  readonly all: Lies[] = []

  constructor(private readonly loads: Plan['loads'], private readonly kept: StationKept, private readonly carry: Carry) {}

  see(t: number): void {
    const { all, kept, carry } = this
    all.length = 0
    for (const load of ALL) {
      const at = this.loads[load]
      if (at !== undefined && !kept.got.includes(load) && !carry.has(load)) {
        const { x, y } = at
        all.push({ load, x, y: y + (STILL.has(load) ? 0 : Math.sin(t * 0.5 + x) * 3) })
      }
    }
    if (kept.small !== null && !carry.has('small')) {
      all.push({ load: 'small', ...kept.small })
    }
  }

  /* The nearest to a place that is nearer than `r`, of those that fit. */
  near(at: { x: number; y: number }, r: number, fits: (k: Lies) => boolean = () => true): Lies | null {
    let best: Lies | null = null
    let least = r
    for (const k of this.all) {
      const d = Math.hypot(k.x - at.x, k.y - at.y)
      if (d < least && fits(k)) {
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
