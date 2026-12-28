import type { Faults } from '../faults/faults'
import type { Plan, Spot } from '../plans/plan'
import type { Load } from './carry.constants'
import type { Carry } from './carry'
import type { StationKept } from '../kept'
import type { Solid } from '../walk/solid'

/* `rests`: it has weight there, and lies on the floor. `n`: which of the cells it is. */
export interface Lies { load: Load; x: number; y: number; rests?: boolean; n?: number }

const ALL = ['chart', 'fuel', 'iron', 'tip', 'heart', 'kit', 'rich'] as const

/* These do not float. */
const STILL = new Set<Load>(['chart', 'tip'])
/* Half as high as each is where it lies, and how far down a floor is looked for. */
const HALF: Partial<Record<Load, number>> = { fuel: 5, iron: 6, heart: 6, kit: 6, rich: 6 }
const DOWN = 160

/* What still lies there for him to take, looked over once a step. */
export class Lying {
  readonly all: Lies[] = []
  /* What he bore as he went down, where it was then. */
  private readonly fell: Lies[] = []

  constructor(private readonly on: Solid, private readonly loads: Plan['loads'], private readonly kept: StationKept, private readonly carry: Carry, private readonly faults: Faults | null = null) {}

  see(t: number): void {
    const { all, fell, kept, carry } = this
    all.length = 0
    all.push(...fell)
    for (const load of ALL) {
      const at = this.loads[load]
      if (at !== undefined && !kept.got.includes(load) && !carry.has(load) && !this.has(load, fell)) {
        all.push(this.lies(load, at, t))
      }
    }
    if (kept.small !== null && !carry.has('small') && !this.has('small', fell)) {
      all.push({ load: 'small', ...kept.small })
    }
    for (const k of this.faults?.cells.lies ?? []) {
      if (k.load === 'cell' || (!carry.has(k.load) && !this.has(k.load, fell))) {
        all.push(k)
      }
    }
  }

  private lies(load: Load, { x, y }: { x: number; y: number }, t: number): Lies {
    if (STILL.has(load)) {
      return { load, x, y }
    }
    const floor = this.on.floats(x, y) ? null : this.on.floorUnder(x, y, DOWN)
    return floor === null ? { load, x, y: y + Math.sin(t * 0.5 + x) * 3 } : { load, x, y: floor - (HALF[load] ?? 0), rests: true }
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

  /* It comes on to his cord, the nearest of its kind to where he reaches or his hook has bitten. */
  take(load: Load, by: Spot, from: Spot | null = null): boolean {
    const k = this.near(by, Infinity, (q) => q.load === load)
    if (k === null) {
      return false
    }
    this.carry.take(load, from?.x ?? k.x, from?.y ?? k.y, 0)
    if (k.n !== undefined) {
      this.faults?.cells.takes(k.n)
    } else if (load === this.faults?.broken.lock.holds) {
      this.faults.cells.lifts()
    }
    this.all.splice(this.all.indexOf(k), 1)
    this.fell.splice(0, Infinity, ...this.fell.filter((q) => q !== k))
    return true
  }

  /* All that is on his cord stays where it is. */
  drops(): void {
    this.fell.push(...this.carry.behind.splice(0).map(({ load, x, y }) => ({ load, x, y })))
  }

  has(load: Load, among: readonly Lies[] = this.all): boolean {
    return among.some((k) => k.load === load)
  }
}
