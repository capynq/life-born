import type { Blow } from '../../force/force'
import { FORE } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { ARMS } from '../river.constants'

const far = (a: Cell, b: Cell): number => Math.hypot(a.col - b.col, (a.row - b.row) / FORE)

/* The place of these ways that is nearest, if it is within `reach`. */
export function besideWay(ways: readonly (readonly Cell[])[], at: Cell, reach: number): Cell | null {
  let best: Cell | null = null
  let least = reach
  for (const way of ways) {
    for (const k of way) {
      const d = far(k, at)
      if (d < least) {
        least = d
        best = k
      }
    }
  }
  return best
}

/* A river that has come to rest takes another way where her fire goes from its bank: an arm of it begins there. */
export class Arm {
  /* Where the fire last was on the bank. */
  private from: Cell | null = null

  /* The place an arm goes from now, once. `wet`: her fire is over water, which may be a pool of the river. */
  step(fire: Blow | null, ways: readonly (readonly Cell[])[], wet: (at: Cell) => boolean): Cell | null {
    if (fire === null) {
      this.from = null
      return null
    }
    const bank = besideWay(ways, fire.at, ARMS.bank) ?? (wet(fire.at) && besideWay(ways, fire.at, ARMS.pool) !== null ? fire.at : null)
    if (bank !== null) {
      this.from = { col: bank.col, row: bank.row }
      return null
    }
    const { from } = this
    if (from === null || far(from, fire.at) < ARMS.parts) {
      return null
    }
    this.from = null
    return from
  }
}
