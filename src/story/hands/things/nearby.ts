import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { apart } from '../../village/lay/lie'
import { seenAt, type Bench } from '../bench'
import { ARM, ROUND_ABOUT } from '../hands.constants'
import type { Thing } from './load'

const LOOK_S = 0.12
const RINGS = [7, 13, 19]

/* What lies within his reach, for the key and for the eye: a thing first, else the water he looks at. */
export class Nearby {
  thing: Thing | null = null
  pool: Cell | null = null
  private due = 0

  constructor(private readonly bench: Bench) {}

  clear(): void {
    this.thing = null
    this.pool = null
    this.due = 0
  }

  /* The thing seen at a place of the picture. */
  at(x: number, y: number): Thing | null {
    const { yard, here } = this.bench
    let best: number = ARM.thing
    let out: Thing | null = null
    for (const k of yard.things) {
      const d = Math.hypot(x - k.col, y - seenAt(here, k) + (k.air?.z ?? 0) + 2)
      if (d < best) {
        best = d
        out = k
      }
    }
    return out
  }

  /* `free`: his hands could take something. */
  step(dt: number, free: boolean): void {
    this.due -= dt
    if (this.due <= 0 || !free) {
      this.clear()
      this.due = LOOK_S
      if (free) {
        this.thing = this.nearest()
        this.pool = this.thing === null ? this.water() : null
      }
    }
  }

  private nearest(): Thing | null {
    const { pilot, yard } = this.bench
    let best: number = ARM.reach
    let out: Thing | null = null
    for (const k of yard.things) {
      const d = apart(k, pilot)
      if (d < best && k.air === null) {
        best = d
        out = k
      }
    }
    return out
  }

  /* The nearest water he can lift from where he stands. */
  water(): Cell | null {
    const { pilot, here } = this.bench
    let best = Infinity
    let out: Cell | null = null
    for (const d of RINGS) {
      for (const [x, y] of ROUND_ABOUT) {
        const at = { col: pilot.col + x * d, row: pilot.row + y * d * FORE }
        const v = d - 6 * (x * Math.cos(pilot.look) + y * Math.sin(pilot.look))
        if (v < best && here.wet(at.col, at.row) > 0 && this.bench.water(at) !== null) {
          best = v
          out = at
        }
      }
    }
    return out
  }
}
