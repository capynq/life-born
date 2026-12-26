import { FORE } from '../../land/ground/ground.constants'
import type { Cell, Here } from '../../land/here'
import { inHomes } from '../homes'
import { offBy } from '../lay/lie'
import type { Hamlet } from '../village'
import { GIFT } from './meet.constants'

export const wayTo = (at: Cell, him: Cell): number => (him.col > at.col ? 1 : -1)

/* Where one who stands there lays a thing for him. */
export const layOf = (at: Cell, him: Cell): Cell => offBy(at, wayTo(at, him) * GIFT.before, 1)

/* Whether one can stand at a place, dry and outside the houses. */
export const standsFree = (here: Here, hamlet: Hamlet, at: Cell): boolean => here.at(at.col, at.row) >= 0 && here.wet(at.col, at.row) === 0 && !inHomes([hamlet], at)

/* The place before him, `far` from him, that is nearest to the one who comes, with no wall between the two and not hidden behind one. */
export function before(here: Here, hamlet: Hamlet, { him, who, far }: { him: Cell; who: Cell; far: number }): Cell {
  const first = Math.atan2((who.row - him.row) / FORE, who.col - him.col)
  let open: Cell | null = null
  for (let n = 0; n < GIFT.turns; n++) {
    const a = first + (n % 2 === 0 ? 1 : -1) * Math.ceil(n / 2) * ((Math.PI * 2) / GIFT.turns)
    const on = (k: number): Cell => offBy(him, Math.cos(a) * far * k, Math.sin(a) * far * k)
    if (GIFT.clear.every((k) => !inHomes([hamlet], on(k)))) {
      if (here.shows(on(1)) && here.shows(layOf(on(1), him))) {
        return on(1)
      }
      open ??= on(1)
    }
  }
  return open ?? who
}
