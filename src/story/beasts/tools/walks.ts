import { WET } from '../../land/ground/ground.constants'
import type { Cell } from '../../land/here'
import { apart } from '../../village/lay/lie'
import { wayTo, type Beast } from '../herd/beast'
import { steps, wayRound, type Land } from '../herd/footing'
import { FOOTING } from '../herd/herd.constants'

/* One step to a place, round whatever stands in the way, slower as it comes near. How far it is yet; `Infinity` where there is no way. */
export function walksTo(dt: number, who: Beast, land: Land, to: Cell, pace: number): number {
  const far = apart(who, to)
  who.thinks -= dt
  if (who.thinks <= 0) {
    who.thinks = FOOTING.thinks
    who.bears = wayRound(land, who, wayTo(who, to), Math.min(far, FOOTING.ahead))
  }
  if (who.does !== 'walk') {
    who.begin('walk', 0)
  }
  who.go(dt, pace * Math.min(1, 0.35 + far / 20), (at) => steps(land, who, at) && land.here.wet(at.col, at.row) < WET.deep)
  return who.bears === null ? Infinity : far
}

/* It stands and keeps its eyes on something. */
export function minds(dt: number, who: Beast, land: Land, what: Cell | null): void {
  if (who.does !== 'watch') {
    who.begin('watch', 0)
    who.aside()
  }
  who.heeds = what
  who.go(dt, 0, (at) => steps(land, who, at))
}
