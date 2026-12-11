import { WORLD_CITY_COLUMNS, WORLD_CITY_NAMES } from '../features/worlds/frame'
import { ruinShown } from '../systems/world/ruins'
import { isCompact } from './worldChain'
import type { WorldRow } from './worldWatch'

/* The ruins the page shows of a world (LB-132 slice B): a living world shows every ruin it holds; an ended world shows only the ruins younger than the sim's one rule (ruinShown, systems/world/ruins.ts), so the picture and the numbers agree with the sim, and a cut-down record shows none. The civ year is the frame's world year. */
const DIED_AT = WORLD_CITY_NAMES.indexOf('diedAt')

/* How many ruins of an ended world's city table are still shown. */
export function ruinsShownIn(cities: Float64Array, civYear: number): number {
  let n = 0
  for (let o = 0; o + WORLD_CITY_COLUMNS <= cities.length; o += WORLD_CITY_COLUMNS) {
    const diedAt = cities[o + DIED_AT]
    n += diedAt >= 0 && ruinShown(diedAt, civYear) ? 1 : 0
  }
  return n
}

/* The ruins a row alone gives, before the world's map exists: all of a living world's, none of a cut-down record's, and for an ended world all its ruins until its ending itself has faded (the oldest ruins may be gone sooner, which the map then shows). */
export function ruinsOfRow(row: WorldRow, civYear: number): number {
  if (row.ended < 0) {
    return row.ruins
  }
  return isCompact(row) || !ruinShown(row.ended, civYear) ? 0 : row.ruins
}
