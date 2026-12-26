import type { Cell } from '../../land/here'
import { BANKS, HEARTH_SEEK, PLOTS } from '../village.constants'
import { WET } from '../../land/ground/ground.constants'
import { apart, cellOf, footway, lengthOf, offBy, type Lie } from './lie'

type Shored = Pick<Lie, 'banks'>

/* The way of a river nearest to a place, or null where none runs within reach. */
function nearestBank({ banks = [] }: Shored, at: Cell, reach: number): Cell | null {
  let best: Cell | null = null
  let least = reach
  for (const k of banks) {
    const d = apart(k, at)
    if (d < least) {
      least = d
      best = k
    }
  }
  return best
}

/* New people settle by running water where there is some near the place they would have had. */
export function drawnTo(lie: Shored, at: Cell): Cell {
  const bank = nearestBank(lie, at, HEARTH_SEEK.most)
  if (bank === null) {
    return at
  }
  const d = apart(bank, at) || 1
  const k = Math.min(BANKS.fire, d) / d
  return { col: bank.col + (at.col - bank.col) * k, row: bank.row + (at.row - bank.row) * k }
}

/* How far from where she stood new people keep their fire: a river he made by her side brings them nearer. */
export const berthAt = (lie: Shored, at: Cell): number => (nearestBank(lie, at, BANKS.house) === null ? HEARTH_SEEK.berth : BANKS.berth)

/* Whether a river runs near a place and one can walk to its bank: not one beyond a bay. */
export function hasBank(lie: Lie, at: Cell): boolean {
  const bank = nearestBank(lie, at, BANKS.house)
  if (bank === null) {
    return false
  }
  const k = Math.min(1, BANKS.edge / (apart(bank, at) || 1))
  const edge = { col: bank.col + (at.col - bank.col) * k, row: bank.row + (at.row - bank.row) * k }
  return footway((col, row) => lie.wet[cellOf(lie, col, row)], at, edge, WET.knee)
}

/* How much less a place for a house is worth, the further it lies from the river; nothing where none runs. */
export function farFromBank(lie: Shored, at: Cell): number {
  const bank = nearestBank(lie, at, BANKS.house)
  return bank === null ? 0 : (apart(bank, at) - BANKS.house) * BANKS.pull
}

/* The land beside the river within a walk of a fire, as places for fields that lie along it. */
export function fieldsBy({ banks = [] }: Shored, hearth: Cell): readonly (Cell & { turn: number })[] {
  const out: (Cell & { turn: number })[] = []
  for (let k = 1; k < banks.length; k++) {
    const x = banks[k].col - banks[k - 1].col
    const y = lengthOf(0, banks[k].row - banks[k - 1].row) * Math.sign(banks[k].row - banks[k - 1].row)
    const long = Math.hypot(x, y)
    if (long === 0 || long > BANKS.every * 2) {
      continue
    }
    for (const side of [BANKS.field, -BANKS.field]) {
      const at = offBy(banks[k], (-y / long) * side, (x / long) * side)
      const d = apart(at, hearth)
      if (d > PLOTS.from && d < PLOTS.to) {
        out.push({ ...at, turn: Math.atan2(y, x) })
      }
    }
  }
  return out
}
