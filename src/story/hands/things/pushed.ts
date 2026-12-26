import type { Answerer, Blow, Force, Target } from '../../force/force'
import type { Cell } from '../../land/here'
import { apart } from '../../village/lay/lie'
import { seenAt, type Bench } from '../bench'
import { ARM, FALL, SHOVE } from '../hands.constants'
import { GLOVE } from '../../glove/glove.constants'
import { isBall, type Thing } from './load'
import type { Loose } from './loose'

/* Loose iron, and balls of water once he has the glove, as it answers a push: it slides and tumbles, and lies where it comes to rest; a ball bursts there. */
export class Pushed implements Answerer {
  constructor(private readonly bench: Bench, private readonly loose: Loose) {}

  aim(force: Force, x: number, y: number, reach = 0): Target | null {
    if (force !== 'push') {
      return null
    }
    const { here, yard } = this.bench
    let best: number = ARM.thing
    let out: Thing | null = null
    for (const k of yard.things) {
      const d = Math.hypot(x - k.col, y - seenAt(here, k) + (k.air?.z ?? 0) + 2)
      if (this.answers(k) && d < best) {
        best = d
        out = k
      }
    }
    return out === null ? null : this.target(out, best, reach)
  }

  around(force: Force, at: Cell, reach: number): Target[] {
    return force === 'push' ? this.bench.yard.things.filter((k) => this.answers(k) && apart(k, at) <= reach).map((k) => this.target(k, 0)) : []
  }

  private answers({ kind }: Thing): boolean {
    return kind === 'iron' || (isBall(kind) && this.bench.gear?.wears(GLOVE) === true)
  }

  private target(k: Thing, off: number, reach = 0): Target {
    const { pilot } = this.bench
    return {
      at: k,
      off,
      /* Beside it, wherever it has slid. */
      get stand(): Cell {
        return { col: k.col + (pilot.col < k.col ? -9 : 9), row: k.row + 1 }
      },
      near: (from) => apart(k, from) < Math.max(ARM.reach, reach),
      goes: (blow) => this.restsAt(k, blow),
      hit: (blow) => this.shove(k, blow),
      over: () => !this.bench.yard.things.includes(k),
    }
  }

  /* About where it will lie: its hops, and what each leaves of its pace. */
  private restsAt(k: Thing, { dir, strength }: Blow): Cell {
    const far = strength * ((2 * SHOVE.hop) / FALL.pull) * SHOVE.rolls
    return { col: k.col + dir.x * far, row: k.row + dir.y * far }
  }

  private shove(k: Thing, { at, dir, strength }: Blow): void {
    const { finds, yard } = this.bench
    if (!yard.things.includes(k)) {
      return
    }
    let { x, y } = dir
    if (x === 0 && y === 0) {
      const d = Math.hypot(k.col - at.col, k.row - at.row)
      x = d > 0 ? (k.col - at.col) / d : 1
      y = d > 0 ? (k.row - at.row) / d : 0
    }
    const lay = k.air === null
    if (k.air === null) {
      /* Taken while it moves, back when it rests, as a thrown one is. */
      if (yard.key !== null) {
        finds.take(yard.key, k.id)
      }
      k.air = { z: 0, vz: SHOVE.hop, vc: 0, vr: 0 }
      this.loose.dust(k, 2)
    }
    k.air.vc = x * strength
    k.air.vr = y * strength
    if (lay) {
      this.loose.judge(k, k.air)
    }
  }
}
