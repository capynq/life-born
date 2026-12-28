import type { Fault } from '../faults/faultPlan'
import type { Keeper } from '../keeper/keeper'
import type { StationLine } from '../line/stationLine'
import type { Walker } from '../walk/walker'
import { ARM } from './carry.constants'
import type { Goal } from './errands'
import type { Lying } from './lying'

interface At {
  keeper: Keeper | null
  line: StationLine
  lying: Lying
  walker: Walker
}

/* His hand hides him before it takes what else is there: when the old one could see him within a moment, or when nothing of that is nearer. */
export function hidesFirst({ keeper, line, lying, walker: { middle } }: At, takes: Goal | null, hungry: Fault | null): boolean {
  const hide = keeper?.comes === true ? keeper.near : null
  if (keeper === null || hide === null) {
    return false
  }
  if (takes === null || keeper.soon) {
    return true
  }
  const to = takes === 'socket' ? hungry?.at.x : takes === 'breaker' ? keeper.home.breaker : takes === 'bottle' ? keeper.ways?.bottle.x : takes === 'line' ? line.find.bit.x : lying.near(middle, ARM.reach)?.x
  return Math.abs((to ?? Infinity) - middle.x) > Math.abs(hide.x - middle.x)
}
