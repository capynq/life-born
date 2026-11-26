import { formsAt } from '../../systems/formation'
import type { SlotMode } from '../../systems/habitability'
import type { PlanetSpec } from '../../systems/types'
import { modeAtTime, type HostFacts } from './facts'

const BISECTIONS = 14

/* When a slot came to carry `after` somewhere in (from, to], for a host read once per stride. A light-curve change is found by bisecting the host's pure light curve between the two reads; a world that formed in the window starts at its formation (birth plus formsAt); anything else (a trait flip, a companion) is timed at the read, `to`. The same time a one-second tick would have seen, to within a second. */
export function changeTime(facts: HostFacts, planet: PlanetSpec, after: SlotMode, from: number, to: number, opens: boolean): number {
  const formed = opens ? facts.born + formsAt(facts.seed, facts.record.sysId, planet) : -Infinity
  return changeTimeBy((time) => modeAtTime(facts, planet, time), formed, after, from, to)
}

/* changeTime on any world's pure mode curve `modeAt`; `formed` is when the world (a moon: its parent) formed, -Infinity when the spell does not open. */
export function changeTimeBy(modeAt: (time: number) => SlotMode, formed: number, after: SlotMode, from: number, to: number): number {
  const lit = modeAt(from) !== after
  if (!lit && formed <= from) {
    return to
  }
  let at = from
  if (lit) {
    let lo = from
    let hi = to
    for (let i = 0; i < BISECTIONS; i++) {
      const mid = (lo + hi) / 2
      if (modeAt(mid) === after) {
        hi = mid
      } else {
        lo = mid
      }
    }
    at = hi
  }
  return Math.min(to, Math.max(at, formed))
}
