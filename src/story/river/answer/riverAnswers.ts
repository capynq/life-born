import type { Answerer, Blow, Force, Target } from '../../force/force'
import { seenAt } from '../../hands/bench'
import type { Cell, Here } from '../../land/here'
import { apart } from '../../village/lay/lie'
import { LEAN, PLUG } from '../river.constants'
import type { Lean } from './lean'
import type { Stone } from './stone'

/* What of the water and the ground a blow can reach. */
interface Wets {
  readonly stone: Stone | null
  burn(blow: Blow, dt: number): void
  drench(blow: Blow): void
}

/* Ice and earth answer heat, dry ground water, and what holds the lake back a push or, where it is ice, a flame. */
export class RiverAnswers implements Answerer {
  constructor(private readonly here: Here, private readonly wets: Wets, private readonly lean: Lean) {}

  aim(force: Force, x: number, y: number): Target | null {
    const { stone } = this.wets
    if (stone === null || !stone.heeds(force)) {
      return null
    }
    const off = Math.hypot(x - stone.at.col, y - seenAt(this.here, stone.at) + PLUG.r)
    return off < PLUG.hit ? this.holder(stone, off) : null
  }

  around(force: Force, at: Cell, reach: number): Target[] {
    const { stone } = this.wets
    const out: Target[] = []
    if (stone !== null && stone.heeds(force) && apart(stone.at, at) < reach + PLUG.r) {
      out.push(this.holder(stone, 0))
    }
    if (force === 'heat') {
      out.push(this.ground(at, (blow, dt) => this.wets.burn(blow, dt)))
    } else if (force === 'water') {
      out.push(this.ground(at, (blow) => this.wets.drench(blow)))
    }
    return out
  }

  private holder(stone: Stone, off: number): Target {
    return { at: stone.at, off, stand: this.lean.stand(stone.at, stone.at), near: (from) => apart(stone.at, from) < LEAN.reach + LEAN.gear, hit: (blow, dt) => stone.hit(blow, dt), over: () => stone.open }
  }

  private ground(at: Cell, hit: Target['hit']): Target {
    return { at, off: 0, stand: at, near: () => true, hit }
  }
}
