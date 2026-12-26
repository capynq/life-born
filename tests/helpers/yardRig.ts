import { inRow } from '../../src/story/station/ships/row'
import type { StationKept } from '../../src/story/station/kept'
import { newYard, workOf } from '../../src/story/station/yard/growth'
import { YARD } from '../../src/story/station/yard/growth.constants'
import { Yard, type Makers } from '../../src/story/station/yard/yard'
import { peopleOf } from './shipRig'
import type { StationPorts } from '../../src/story/station/stationScene'
import { onFoot, type OnFoot } from './stationRig'

const CIV = 3
export const MAKERS: Makers = { civ: CIV, slot: 0, by: peopleOf(CIV), risen: 0 }
/* The first ship of their row. */
export const FIRST = inRow(MAKERS.by, 0)
/* A yard whose ships are all like that one. */
export const asFirst = (): typeof FIRST => FIRST
/* How many years this people takes for a ship. */
export const TAKES = YARD.ship / workOf(newYard(CIV, 0), YARD.after + YARD.ship)

export interface OnYard extends OnFoot { yard: Yard; year(to?: number): number }

export const yardOf = (grown: number, calm = false): { yard: Yard; kept: StationKept & { yard: object }; year(to?: number): number } => {
  let now = YARD.after + TAKES * grown
  const own = newYard(CIV, 0)
  const year = (to = now): number => (now = to)
  return { yard: new Yard(own, MAKERS, () => now, calm), kept: { kind: 'yard', slot: 0, got: [], spent: false, small: null, yard: own }, year }
}

/* A pilot on a living yard, its ship `grown` so far. */
export function onYard(grown: number, calm = false, more: Partial<StationPorts> = {}): OnYard {
  const { yard, kept, year } = yardOf(grown, calm)
  return { ...onFoot(kept, calm, { sheets: yard.sheets, far: yard.far, yard, ...more }), yard, year }
}
