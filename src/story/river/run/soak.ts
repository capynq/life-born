import { hash } from '../../base/math'
import { FORE } from '../../land/ground/ground.constants'
import { PUFF } from '../../land/view/puff'
import type { Brush } from './brush'
import { SNOWS, SOAK } from '../river.constants'

const REST = 9999
const WETS = 0
const GREENS = 1
const BLOOMS = 2
const STAGES = 4

/* What running water tells of where it comes and what it leaves. */
export type Wets = Pick<Soak, 'seed' | 'forget'>

/* The four cells beside one, and how much farther each way is for the wet. */
export const besideOf = (w: number): readonly (readonly [number, number])[] => [[1, 1], [-1, 1], [w, 1 / FORE], [-w, 1 / FORE]]

/* How far outside the water the cell `j` lies beside `o`, that lies `d` outside it (below 0 inside): sooner downhill than up, never as water over a step, and as ragged as the ground is uneven. */
export function wetTo(floor: ArrayLike<number>, w: number, o: number, j: number, far: number, d: number): number {
  const rise = floor[j] - floor[o]
  const rough = far * (0.35 + 1.7 * PUFF[(((j / w) * 2.6) & 255) * 256 + (((j % w) * 2) & 255)] ** 1.5)
  return d <= 0 && Math.abs(rise) > 1 ? 0.5 : d + rough + (d > 0 ? Math.max(0, rise) * SOAK.up : 0)
}

/* The wet that goes out from water: every cell has its hour, and hands it on to those beside it, sooner downhill than up. It is as ragged as the ground is uneven. */
export class Soak {
  /* How far each cell lies outside the water, below 0 inside it. */
  private readonly off: Float32Array
  private readonly due: number[][] = Array.from({ length: SOAK.buckets }, () => [])
  private tick = 0
  private rest = 0

  constructor(private readonly brush: Brush) {
    this.off = new Float32Array(brush.g.floor.length).fill(REST)
  }

  /* Water comes to a cell, and `wide` cells about it lie in its bed. */
  seed(o: number, wide: number): void {
    if (o >= 0 && -wide < this.off[o]) {
      this.off[o] = -wide
      this.at(0, o, WETS)
    }
  }

  /* Water has gone from these: they may be wetted anew. */
  forget(cells: Int32Array): void {
    cells.forEach((o) => (this.off[o] = REST))
  }

  private at(seconds: number, o: number, stage: number): void {
    const wait = Math.min(SOAK.buckets - 2, Math.max(1, Math.round(seconds * SOAK.ticks)))
    this.due[(this.tick + wait) % SOAK.buckets].push(o * STAGES + stage)
  }

  step(dt: number): void {
    this.rest += dt * SOAK.ticks
    for (; this.rest >= 1; this.rest--) {
      this.tick = (this.tick + 1) % SOAK.buckets
      const now = this.due[this.tick]
      this.due[this.tick] = []
      for (const k of now) {
        this.reach(Math.floor(k / STAGES), k % STAGES)
      }
    }
  }

  /* So many seconds at once. */
  hurry(seconds: number): void {
    this.step(seconds)
  }

  private reach(o: number, stage: number): void {
    const { brush, off } = this
    const d = off[o]
    if (stage === GREENS) {
      brush.green(o, d)
    } else if (stage === BLOOMS) {
      brush.bloom(o)
    } else {
      this.wets(o, d)
    }
  }

  private wets(o: number, d: number): void {
    const { brush, off } = this
    const { g } = brush
    if (d <= 0) {
      brush.water(o, 0.6 - d)
    } else {
      const snow = SNOWS.has(brush.matAt(o))
      if (g.wet[o] > 0 || d > (snow ? SOAK.snow : brush.bears(o) ? SOAK.dry : SOAK.bare)) {
        return
      }
      brush.damp(o, d)
      this.at(SOAK.greens * (0.6 + hash(o, 3)) + d * 0.05, o, GREENS)
      if (hash(o, 5) < 0.05 * (1 - d / 50)) {
        this.at(SOAK.blooms * (0.7 + hash(o, 7)) + d * 0.1, o, BLOOMS)
      }
    }
    for (const [step, far] of besideOf(g.w)) {
      const j = o + step
      if (j < 0 || j >= off.length) {
        continue
      }
      const to = wetTo(g.floor, g.w, o, j, far, d)
      if (to < off[j] - 0.4) {
        off[j] = to
        this.at(to <= 0 ? SOAK.flood * far : (SOAK.wet + to * SOAK.slows) * far, j, WETS)
      }
    }
  }
}
