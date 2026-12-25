import { PLATES, SHAPES } from '../hands/things/inks.constants'
import type { Thing } from '../hands/things/load'
import type { Ground } from '../land/ground/ground'
import type { Grown } from '../leap/grown'
import { ISLET_ID, HOOPS_ID, LUMP_ID } from './yonder.constants'

/* What lies where only a leap or an old trail leads: iron on small islands, the hoops at the end of the prints, and the gleaming lump on the last rock of the cleft. */
export function yonderThings({ isles = [], yonder }: Pick<Ground, 'isles' | 'yonder'>, seed: number, { springs }: Grown): Thing[] {
  const iron = isles.flatMap(({ col, row, gem }, k): Thing[] => (gem ? [] : [{ kind: 'iron', col, row, id: ISLET_ID + k, shape: PLATES + ((seed + k) % (SHAPES.length - PLATES)), air: null }]))
  if (yonder === undefined) {
    return iron
  }
  const lump: Thing = { kind: 'gleam', col: yonder.lump.col, row: yonder.lump.row, id: LUMP_ID, shape: 0, air: null }
  return springs ? [...iron, lump] : [...iron, lump, { kind: 'hoops', col: yonder.hoops.col, row: yonder.hoops.row, id: HOOPS_ID, shape: 0, air: null }]
}
