import { ERA } from '../../../systems/world/config'
import { M } from '../mats.constants'
import { FAMILY } from '../types'
import { QUARTER } from '../plan/streets.constants'
import { DEEP_QUARTERS } from './deepStyle.constants'
import { fashionOf } from './style'
import { SHAPE as S, type Fashion } from './shapes.constants'

type Shapes = Fashion['shapes']
type Part = Partial<Fashion> & { shapes: Shapes }
type Quarters = Readonly<Partial<Record<number, Part>>>

const { blocks, towers, works, harbour, villas } = QUARTER

/* Works and docks look alike the world over: what they are for shapes them, not who built them. */
const WORKS: Readonly<Record<number, Part>> = {
  [ERA.industrial]: { shapes: [[S.works, 7], [S.tanks, 1]], yard: [M.ash, M.ballast, M.ash] },
  [ERA.space]: { shapes: [[S.works, 4], [S.tanks, 2], [S.warehouse, 3]], walls: [M.concreteA, M.steelA, M.concreteB], roofs: [M.metalA, M.metalB, M.solar], yard: [M.concreteB, M.asphalt] },
  [ERA.interstellar]: { shapes: [[S.glasshouse, 5], [S.tanks, 1], [S.park, 3]], roofs: [M.glassC, M.metalA], yard: [M.grassB, M.paving] },
  [ERA.mega]: { shapes: [[S.glasshouse, 5], [S.park, 4]], roofs: [M.glassC], yard: [M.garden, M.grassB] },
}
const DOCKS: Readonly<Record<number, Part>> = {
  [ERA.kingdoms]: { shapes: [[S.warehouse, 1]] },
  [ERA.earlyModern]: { shapes: [[S.warehouse, 1]] },
  [ERA.industrial]: { shapes: [[S.warehouse, 5], [S.works, 1]], yard: [M.cobble, M.ash] },
  [ERA.space]: { shapes: [[S.stacks, 5], [S.warehouse, 2]], walls: [M.steelA, M.steelB], roofs: [M.metalA, M.metalB], yard: [M.concreteB, M.asphalt] },
}

const GARDEN: Fashion['yard'] = [M.grassB, M.garden, M.grassA]

const RIVERSTONE: Readonly<Record<number, Quarters>> = {
  [ERA.industrial]: {
    [blocks]: { shapes: [[S.row, 1]], yard: [M.cobble] },
    [towers]: { shapes: [[S.row, 2], [S.courtyard, 1]], walls: [M.stoneA, M.stoneB], roofs: [M.slate, M.copper], yard: [M.paving] },
    [villas]: { shapes: [[S.villa, 1]], walls: [M.plasterA, M.brickA, M.plasterB], roofs: [M.tileB, M.slate, M.tileA], yard: GARDEN },
  },
  [ERA.space]: {
    [blocks]: { shapes: [[S.slab, 5], [S.row, 2], [S.park, 1]], walls: [M.brickA, M.plasterA, M.concreteA, M.brickB], roofs: [M.flatA, M.garden, M.flatB], yard: [M.grassB, M.paving, M.grassB] },
    [towers]: { shapes: [[S.tower, 1]], yard: [M.paving] },
    [villas]: { shapes: [[S.villa, 7], [S.park, 1]], walls: [M.plasterA, M.brickA], roofs: [M.tileB, M.slateDark, M.solar], yard: GARDEN },
  },
  [ERA.interstellar]: {
    [blocks]: { shapes: [[S.terraces, 4], [S.park, 4]], yard: GARDEN },
    [towers]: { shapes: [[S.terraces, 3], [S.spire, 1]], yard: GARDEN },
    [villas]: { shapes: [[S.turf, 2], [S.park, 5]], walls: [M.stoneA], roofs: [M.garden], yard: GARDEN },
  },
  [ERA.mega]: {
    [blocks]: { shapes: [[S.terraces, 2], [S.park, 6]], yard: GARDEN },
    [towers]: { shapes: [[S.terraces, 5], [S.park, 2]], yard: GARDEN },
    [villas]: { shapes: [[S.turf, 1], [S.park, 6]], walls: [M.stoneA], roofs: [M.garden], yard: GARDEN },
  },
}

const COURTS: Fashion['yard'] = [M.paving, M.sandDark, M.garden]
const SANDCOURT: Readonly<Record<number, Quarters>> = {
  [ERA.industrial]: {
    [blocks]: { shapes: [[S.courtyard, 4], [S.row, 2]], walls: [M.plasterB, M.adobeB, M.plasterA], roofs: [M.flatA, M.adobeA], yard: [M.paving] },
    [towers]: { shapes: [[S.courtyard, 2], [S.dome, 1]], walls: [M.plasterA], roofs: [M.plasterB], yard: [M.paving] },
    [villas]: { shapes: [[S.windTower, 2], [S.cube, 3]], yard: [M.sandDark, M.garden] },
  },
  [ERA.space]: {
    [blocks]: { shapes: [[S.courtyard, 5], [S.slab, 2], [S.dome, 1]], walls: [M.plasterA, M.plasterB], roofs: [M.solar, M.plasterA, M.plasterB], yard: COURTS },
    [towers]: { shapes: [[S.sail, 1]], walls: [M.plasterA, M.steelA], roofs: [M.solar, M.plasterA], yard: [M.paving] },
    [villas]: { shapes: [[S.windTower, 2], [S.courtyard, 3], [S.villa, 2]], walls: [M.plasterA], roofs: [M.plasterB, M.solar], yard: COURTS },
  },
  [ERA.interstellar]: {
    [blocks]: { shapes: [[S.canopy, 5], [S.dome, 2], [S.park, 2]], yard: COURTS },
    [towers]: { shapes: [[S.sail, 2], [S.canopy, 1]], yard: [M.paving, M.garden] },
    [villas]: { shapes: [[S.dome, 2], [S.park, 4]], yard: COURTS },
  },
  [ERA.mega]: {
    [blocks]: { shapes: [[S.canopy, 5], [S.park, 5]], yard: COURTS },
    [towers]: { shapes: [[S.canopy, 3], [S.park, 2]], yard: COURTS },
    [villas]: { shapes: [[S.dome, 1], [S.park, 6]], yard: COURTS },
  },
}

const COLD: Fashion['yard'] = [M.snowDark, M.paving, M.moss]
const FROSTHOLM: Readonly<Record<number, Quarters>> = {
  [ERA.industrial]: {
    [blocks]: { shapes: [[S.row, 3], [S.stave, 1]], walls: [M.brickB, M.peopleA, M.stoneB], roofs: [M.slate, M.slateDark], yard: [M.cobble] },
    [towers]: { shapes: [[S.steep, 1]], walls: [M.stoneB, M.brickB], roofs: [M.slateDark, M.copper], yard: [M.cobble] },
    [villas]: { shapes: [[S.stave, 1]], walls: [M.peopleA, M.cropA, M.timber, M.plasterA], roofs: [M.shingle, M.slate], yard: [M.moss, M.grassB] },
  },
  [ERA.space]: {
    [blocks]: { shapes: [[S.steep, 3], [S.slab, 2]], walls: [M.timber, M.plasterA, M.peopleA], roofs: [M.metalB, M.slate], yard: COLD },
    [towers]: { shapes: [[S.steep, 1]], walls: [M.steelA, M.glassA], roofs: [M.metalA, M.metalB], yard: [M.paving] },
    [villas]: { shapes: [[S.stave, 4], [S.bubble, 1]], walls: [M.peopleA, M.timber, M.cropA], roofs: [M.metalB, M.shingle], yard: COLD },
  },
  [ERA.interstellar]: {
    [blocks]: { shapes: [[S.steep, 2], [S.bubble, 3], [S.park, 3]], walls: [M.timber, M.iceWall], roofs: [M.metalA, M.iceWall], yard: COLD },
    [towers]: { shapes: [[S.crystal, 1]], yard: COLD },
    [villas]: { shapes: [[S.bubble, 2], [S.turf, 1], [S.park, 4]], roofs: [M.turf, M.metalA], yard: COLD },
  },
  [ERA.mega]: {
    [blocks]: { shapes: [[S.bubble, 3], [S.crystal, 1], [S.park, 5]], yard: COLD },
    [towers]: { shapes: [[S.crystal, 1]], yard: COLD },
    [villas]: { shapes: [[S.bubble, 1], [S.park, 5]], yard: COLD },
  },
}

const TIDEWRIGHT: Readonly<Record<number, Quarters>> = {
  [ERA.industrial]: {
    [blocks]: { shapes: [[S.row, 3], [S.shell, 2]], walls: [M.coralB, M.shell, M.coralA], roofs: [M.copper, M.metalB, M.shingle], yard: [M.timber] },
    [towers]: { shapes: [[S.shell, 2], [S.dome, 1]], walls: [M.shell], roofs: [M.copper, M.peopleB], yard: [M.paving] },
    [villas]: { shapes: [[S.stilt, 1]], yard: [M.sand] },
  },
  [ERA.space]: {
    [blocks]: { shapes: [[S.shell, 3], [S.slab, 2], [S.bubble, 1]], walls: [M.shell, M.coralB], roofs: [M.shell, M.garden, M.metalA], yard: [M.paving, M.garden] },
    [towers]: { shapes: [[S.pods, 1]], walls: [M.shell], roofs: [M.shell, M.metalA], yard: [M.paving] },
    [villas]: { shapes: [[S.stilt, 3], [S.raft, 1]], walls: [M.shell, M.coralB], roofs: [M.shell, M.peopleB, M.solar], yard: [M.sand] },
  },
  [ERA.interstellar]: {
    [blocks]: { shapes: [[S.bubble, 3], [S.shell, 3], [S.park, 2]], yard: [M.garden, M.paving] },
    [towers]: { shapes: [[S.pods, 3], [S.needle, 1]], walls: [M.shell], roofs: [M.shell, M.peopleB], yard: [M.garden] },
    [villas]: { shapes: [[S.raft, 2], [S.shell, 1], [S.park, 1]], walls: [M.shell], roofs: [M.canvas, M.shell], yard: [M.sand] },
  },
  [ERA.mega]: {
    [blocks]: { shapes: [[S.pods, 2], [S.bubble, 2], [S.park, 4]], walls: [M.shell, M.coralB], roofs: [M.shell, M.peopleB], yard: [M.garden] },
    [towers]: { shapes: [[S.pods, 1]], walls: [M.shell, M.coralB], roofs: [M.shell, M.peopleB], yard: [M.garden] },
    [villas]: { shapes: [[S.raft, 2], [S.shell, 1]], walls: [M.shell], roofs: [M.canvas, M.shell], yard: [M.sand] },
  },
}

const BY_FAMILY: Readonly<Record<number, Readonly<Record<number, Quarters>>>> = {
  [FAMILY.riverstone]: RIVERSTONE,
  [FAMILY.sandcourt]: SANDCOURT,
  [FAMILY.frostholm]: FROSTHOLM,
  [FAMILY.tidewright]: TIDEWRIGHT,
  [FAMILY.deepglow]: DEEP_QUARTERS,
}

/* What a late age builds between the old houses: of their size and in their colours, now and then with a roof of its own time. */
function between(family: number, era: number): Part {
  const old = fashionOf(family, ERA.earlyModern)
  const now = fashionOf(family, era)
  return { shapes: old.shapes, walls: [...old.walls, ...old.walls, now.walls[0]], roofs: [...old.roofs, ...old.roofs, now.roofs[0]], yard: old.yard }
}

const cache = new Map<number, Fashion>()

/* How a people of an age builds in a quarter of its town: the age's own fashion, with what the quarter is for laid over it. */
export function quarterFashion(family: number, era: number, quarter: number): Fashion {
  const key = family * 64 + era * 8 + quarter
  let fashion = cache.get(key)
  if (fashion === undefined) {
    const part = quarter === QUARTER.old && era >= ERA.industrial ? between(family, era) : quarter === works ? WORKS[era] : quarter === harbour ? (DOCKS[era] ?? BY_FAMILY[family][era]?.[blocks]) : BY_FAMILY[family][era]?.[quarter]
    fashion = { ...fashionOf(family, era), ...part }
    cache.set(key, fashion)
  }
  return fashion
}
