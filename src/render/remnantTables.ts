import type { BakedTable } from './bakedTable'
import { ORBITS } from './closeHoleOrbit'
import { DUST, LENS_RATIO } from './holeSky'
import { CRUST } from './neutronBall'
import { FAN_WALLS } from './neutronBeams'

/* Slices a frame: about a third of a millisecond, under 2 at worst (timed in bun). */
const SLICES = 8
/* In baking order: the photon orbits come before the lens tables that read them, which would otherwise build all of them inside one slice. */
export const REMNANT_TABLES: readonly BakedTable<unknown>[] = [ORBITS, CRUST, FAN_WALLS, DUST, LENS_RATIO]

/* Bakes the tables of the remnants ahead, a few slices a frame, so the first one in view costs no more than the next. */
export function pumpRemnantTables(): void {
  let left = SLICES
  for (const table of REMNANT_TABLES) {
    while (table.step()) {
      if (--left <= 0) {
        return
      }
    }
  }
}
