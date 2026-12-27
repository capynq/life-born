import type { Answerer, Force, Target } from '../../force/force'
import { seenAt, type Bench } from '../../hands/bench'
import type { Cell } from '../../land/here'
import { apart, offBy } from '../../village/lay/lie'
import { ROD } from '../rod.constants'
import { GLINTS, WAKES } from '../storm/storm.constants'
import type { Lamp } from '../storm/site'

/* How far the old ship reaches about her middle. */
const HULL = 22

/* Iron in a ground: a spark goes to it and through it. A lamp that is dead wakes from one, and the old ship's lamps glimmer. */
export class Metal implements Answerer {
  /* What glimmers still, and for how long. */
  readonly glints = new Map<Cell, number>()

  constructor(private readonly bench: Bench, private readonly lamps: () => readonly Lamp[]) {}

  aim(): Target | null {
    return null
  }

  around(force: Force, at: Cell, reach: number): Target[] {
    if (force !== 'shock') {
      return []
    }
    const { wreck, things } = this.bench.yard
    const out: Target[] = []
    for (const k of things) {
      if ((k.kind === 'iron' || k.kind === ROD) && k.air === null && apart(k, at) <= reach) {
        out.push(this.target(k, k.kind === ROD ? 16 : 4, 4))
      }
    }
    if (wreck !== null && apart(wreck, at) <= reach + HULL) {
      out.push({ ...this.target(wreck, 14, HULL) })
    }
    for (const k of this.lamps()) {
      if (apart(k, at) <= reach) {
        out.push(this.target(k, k.high, 3, (by) => {
          k.lit = Math.max(k.lit, by === 'world' ? WAKES.world : WAKES.hand)
        }))
      }
    }
    return out
  }

  private target(at: Cell, up: number, wide: number, wakes?: (by: string) => void): Target {
    const { here } = this.bench
    return {
      at, off: 0, wide, metal: true, stand: offBy(at, 0, wide + 8), near: (from) => apart(from, at) < wide + 12,
      seen: () => ({ x: at.col, y: seenAt(here, at) - up }),
      hit: ({ by }) => {
        this.glints.set(at, GLINTS.s)
        wakes?.(by)
      },
    }
  }

  clear(): void {
    this.glints.clear()
  }

  rest(dt: number): void {
    for (const [at, s] of this.glints) {
      if (s <= dt) {
        this.glints.delete(at)
      } else {
        this.glints.set(at, s - dt)
      }
    }
  }
}
