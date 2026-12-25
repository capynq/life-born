import { ERA } from '../../../systems/world/config'
import { M } from '../mats.constants'
import { QUARTER } from '../plan/streets.constants'
import { SHAPE as S, type Fashion } from './shapes.constants'

/* The people of the sea under the ice: shells and coral grown into rooms, black stone, and light of their own in all they build. */
const REEF: Fashion['yard'] = [M.garden, M.paving, M.moss]

export const DEEPGLOW: readonly Fashion[] = [
  { walls: [M.hide], roofs: [M.hide, M.kelp], shapes: [[S.tent, 2], [S.shell, 2]], yard: [M.path] },
  { walls: [M.shell, M.coralB], roofs: [M.shell, M.kelp, M.coralB], shapes: [[S.shell, 5], [S.turf, 2]], yard: [M.path, M.moss] },
  { walls: [M.shell, M.coralB, M.stoneDark], roofs: [M.shell, M.coralA, M.shell, M.kelp], shapes: [[S.shell, 6], [S.dome, 2], [S.turf, 1]], yard: [M.cobble, M.moss] },
  { walls: [M.shell, M.coralB, M.stoneDark, M.shell], roofs: [M.coralA, M.shell, M.peopleB, M.coralB], shapes: [[S.shell, 5], [S.dome, 4], [S.courtyard, 1]], yard: [M.cobble, M.garden] },
  { walls: [M.stoneDark, M.coralB, M.shell], roofs: [M.copper, M.shell, M.metalB, M.coralA], shapes: [[S.shell, 4], [S.dome, 3], [S.bubble, 2]], yard: [M.cobble, M.ash] },
  { walls: [M.shell, M.steelA, M.coralB], roofs: [M.glassC, M.shell, M.metalA], shapes: [[S.bubble, 5], [S.pods, 3, 0.4], [S.shell, 3]], yard: [M.paving, M.garden] },
  { walls: [M.shell, M.glassC], roofs: [M.glassC, M.shell, M.peopleB], shapes: [[S.pods, 4, 0.3], [S.bubble, 4], [S.park, 3, 0, 0.7]], yard: REEF },
  { walls: [M.glassC, M.shell], roofs: [M.glassC, M.glowSoft, M.peopleB], shapes: [[S.pods, 4, 0.3], [S.bubble, 4], [S.needle, 1, 0.7], [S.park, 4, 0, 0.7]], yard: REEF },
]

type Part = Partial<Fashion> & Pick<Fashion, 'shapes'>
const { blocks, towers, villas } = QUARTER

export const DEEP_QUARTERS: Readonly<Record<number, Readonly<Partial<Record<number, Part>>>>> = {
  [ERA.industrial]: {
    [blocks]: { shapes: [[S.dome, 4], [S.shell, 1]], walls: [M.stoneDark, M.coralB], roofs: [M.copper, M.metalB, M.shell], yard: [M.cobble] },
    [towers]: { shapes: [[S.dome, 1], [S.bubble, 2]], walls: [M.shell], roofs: [M.copper, M.peopleB], yard: [M.paving] },
    [villas]: { shapes: [[S.shell, 1]], yard: REEF },
  },
  [ERA.space]: {
    [blocks]: { shapes: [[S.bubble, 3], [S.dome, 3]], walls: [M.shell, M.coralB, M.steelA], roofs: [M.shell, M.metalA, M.glassC], yard: [M.paving, M.garden] },
    [towers]: { shapes: [[S.pods, 4], [S.needle, 1]], walls: [M.steelA, M.shell], roofs: [M.glassC, M.metalA], yard: [M.paving] },
    [villas]: { shapes: [[S.shell, 3], [S.bubble, 2]], yard: REEF },
  },
  [ERA.interstellar]: {
    [blocks]: { shapes: [[S.bubble, 4], [S.park, 3]], yard: REEF },
    [towers]: { shapes: [[S.pods, 3], [S.needle, 1]], yard: REEF },
    [villas]: { shapes: [[S.shell, 2], [S.park, 4]], yard: REEF },
  },
  [ERA.mega]: {
    [blocks]: { shapes: [[S.bubble, 3], [S.park, 5]], yard: REEF },
    [towers]: { shapes: [[S.pods, 3], [S.needle, 2]], yard: REEF },
    [villas]: { shapes: [[S.shell, 1], [S.park, 5]], yard: REEF },
  },
}
