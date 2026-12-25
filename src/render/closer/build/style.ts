import { hash32 } from '../../../sim/rng'
import { M } from '../mats.constants'
import { FAMILY } from '../types'
import { DEEPGLOW } from './deepStyle.constants'
import { SHAPE, type Fashion } from './shapes.constants'

/* The trees a people has in its gardens and along its streets. */
const TREES: Readonly<Record<number, readonly number[]>> = {
  [FAMILY.riverstone]: [M.leafA, M.leafB, M.blossom, M.leafC, M.leafB],
  [FAMILY.sandcourt]: [M.palm, M.palm, M.leafB, M.hedge],
  [FAMILY.frostholm]: [M.conifer, M.leafA, M.coniferDark, M.leafB],
  [FAMILY.tidewright]: [M.palm, M.leafA, M.palm, M.coralB],
  [FAMILY.deepglow]: [M.coralA, M.kelp, M.coralB, M.glowSoft],
}
export const treesOf = (family: number): readonly number[] => TREES[family]

const S = SHAPE

/* Eight ages for each family (systems/world ERA): camps, villages, kingdoms, early modern, industrial, space, interstellar, mega. */
const RIVERSTONE: readonly Fashion[] = [
  { walls: [M.hide], roofs: [M.hide, M.canvasDark], shapes: [[S.tent, 3], [S.roundHut, 1]], yard: [M.path, M.meadow] },
  { walls: [M.wattle, M.timber], roofs: [M.thatch, M.thatch, M.thatchDark], shapes: [[S.cottage, 5], [S.longhouse, 2], [S.roundHut, 2]], yard: [M.path, M.cropC, M.meadow] },
  { walls: [M.plasterA, M.plasterB, M.stoneA], roofs: [M.tileA, M.tileB, M.thatch, M.tileC], shapes: [[S.townhouse, 6], [S.cottage, 3], [S.courtyard, 1]], yard: [M.cobble, M.path, M.grassB] },
  { walls: [M.plasterA, M.plasterB, M.plasterC, M.brickA], roofs: [M.tileA, M.tileB, M.slate, M.tileC], shapes: [[S.townhouse, 7], [S.row, 2], [S.courtyard, 2]], yard: [M.cobble, M.grassB, M.cobble] },
  { walls: [M.brickA, M.brickB, M.stoneB, M.brickA], roofs: [M.slate, M.slateDark, M.tileB, M.slate], shapes: [[S.row, 8], [S.works, 1, 0, 0.5], [S.townhouse, 3]], yard: [M.cobble, M.ash, M.grassB] },
  { walls: [M.concreteA, M.plasterA, M.brickA, M.stoneA], roofs: [M.flatA, M.flatB, M.garden], shapes: [[S.slab, 4, 0.1], [S.tower, 5, 0.45], [S.row, 4, 0, 0.3], [S.park, 2, 0, 0.7]], yard: [M.grassB, M.paving, M.grassB] },
  { walls: [M.stoneA, M.plasterA, M.stoneA], roofs: [M.garden, M.leafB, M.garden], shapes: [[S.terraces, 6], [S.spire, 2, 0.6], [S.park, 6, 0, 0.8]], yard: [M.grassB, M.garden, M.grassB] },
  { walls: [M.stoneA, M.plasterA], roofs: [M.garden, M.leafB, M.grassC], shapes: [[S.terraces, 6, 0.12], [S.spire, 1, 0.7], [S.park, 7, 0, 0.75]], yard: [M.garden, M.grassB, M.grassB] },
]

const SANDCOURT: readonly Fashion[] = [
  { walls: [M.hide, M.canvas], roofs: [M.canvas, M.canvasDark, M.hide], shapes: [[S.tent, 4]], yard: [M.path, M.sand] },
  { walls: [M.adobeA, M.adobeB], roofs: [M.adobeA, M.adobeB], shapes: [[S.cube, 6], [S.roundHut, 2]], yard: [M.path, M.sandDark] },
  { walls: [M.adobeA, M.plasterA, M.adobeB], roofs: [M.adobeA, M.adobeB, M.plasterB], shapes: [[S.cube, 6], [S.courtyard, 3], [S.dome, 1], [S.windTower, 1]], yard: [M.path, M.sandDark] },
  { walls: [M.plasterA, M.adobeA, M.plasterB], roofs: [M.plasterB, M.adobeA], shapes: [[S.cube, 5], [S.courtyard, 4], [S.dome, 2], [S.windTower, 2]], yard: [M.paving, M.path] },
  { walls: [M.adobeB, M.brickA, M.plasterB, M.adobeA], roofs: [M.flatA, M.adobeA, M.plasterB], shapes: [[S.cube, 5], [S.row, 2], [S.works, 1, 0, 0.5], [S.courtyard, 3]], yard: [M.path, M.ash, M.paving] },
  { walls: [M.plasterA, M.concreteA, M.plasterB], roofs: [M.solar, M.flatA, M.plasterB, M.plasterA], shapes: [[S.slab, 4, 0.2], [S.tower, 4, 0.5], [S.courtyard, 5, 0, 0.5], [S.dome, 2, 0, 0.6], [S.park, 1, 0, 0.6]], yard: [M.paving, M.sandDark] },
  { walls: [M.plasterA, M.shell, M.plasterB], roofs: [M.canvas, M.plasterA, M.solar], shapes: [[S.canopy, 5], [S.dome, 3, 0, 0.7], [S.sail, 4, 0.55], [S.park, 3, 0, 0.6]], yard: [M.paving, M.garden, M.sand] },
  { walls: [M.shell, M.plasterA], roofs: [M.canvas, M.peopleC, M.plasterA], shapes: [[S.canopy, 6], [S.dome, 3, 0, 0.8], [S.sail, 4, 0.6], [S.park, 5, 0, 0.7]], yard: [M.garden, M.paving, M.garden] },
]

const FROSTHOLM: readonly Fashion[] = [
  { walls: [M.hide], roofs: [M.hide, M.snowDark], shapes: [[S.tent, 3], [S.turf, 1]], yard: [M.mud, M.snowDark] },
  { walls: [M.timberDark, M.timber], roofs: [M.turf, M.turf, M.thatchDark], shapes: [[S.turf, 5], [S.longhouse, 3]], yard: [M.mud, M.dry] },
  { walls: [M.timberDark, M.timber], roofs: [M.shingle, M.turf, M.shingle], shapes: [[S.stave, 4], [S.longhouse, 3], [S.turf, 2]], yard: [M.mud, M.path] },
  { walls: [M.peopleA, M.plasterA, M.timber, M.cropA], roofs: [M.shingle, M.slate, M.turf], shapes: [[S.stave, 6], [S.townhouse, 2]], yard: [M.path, M.cobble] },
  { walls: [M.brickB, M.peopleA, M.stoneB, M.timber], roofs: [M.slate, M.slateDark, M.metalB], shapes: [[S.row, 5], [S.stave, 5], [S.works, 1, 0, 0.5]], yard: [M.cobble, M.ash, M.snowDark] },
  { walls: [M.steelA, M.plasterA, M.timber, M.peopleA], roofs: [M.metalA, M.metalB, M.slate], shapes: [[S.slab, 4, 0.15], [S.stave, 5, 0, 0.35], [S.bubble, 2, 0, 0.6], [S.tower, 4, 0.5], [S.park, 1, 0, 0.5]], yard: [M.snowDark, M.paving] },
  { walls: [M.iceWall, M.steelA, M.iceWall], roofs: [M.glassC, M.metalA, M.iceWall], shapes: [[S.crystal, 5, 0.3], [S.bubble, 4, 0, 0.6], [S.stave, 3, 0, 0.35], [S.park, 3, 0, 0.6]], yard: [M.snowDark, M.snow, M.paving] },
  { walls: [M.iceWall], roofs: [M.iceWall, M.glassC], shapes: [[S.crystal, 6, 0.3], [S.bubble, 4, 0, 0.55], [S.park, 5, 0, 0.6]], yard: [M.snow, M.snowDark, M.garden] },
]

const TIDEWRIGHT: readonly Fashion[] = [
  { walls: [M.timber], roofs: [M.thatch, M.canvasDark], shapes: [[S.raft, 3], [S.stilt, 1]], yard: [M.sand] },
  { walls: [M.wattle, M.timber], roofs: [M.thatch, M.palm, M.thatchDark], shapes: [[S.stilt, 6], [S.raft, 2]], yard: [M.sand] },
  { walls: [M.coralB, M.shell, M.timber], roofs: [M.thatch, M.shingle, M.peopleB], shapes: [[S.stilt, 5], [S.shell, 3], [S.raft, 1]], yard: [M.sand, M.timber] },
  { walls: [M.shell, M.coralB, M.plasterA], roofs: [M.peopleB, M.shingle, M.shell], shapes: [[S.shell, 4], [S.stilt, 4], [S.dome, 1]], yard: [M.timber, M.sand] },
  { walls: [M.coralA, M.shell, M.coralB, M.timber], roofs: [M.copper, M.metalB, M.shingle, M.peopleB], shapes: [[S.shell, 4], [S.row, 2], [S.works, 1, 0, 0.5], [S.stilt, 4]], yard: [M.timber, M.paving] },
  { walls: [M.shell, M.concreteA, M.coralB], roofs: [M.metalA, M.garden, M.shell], shapes: [[S.bubble, 3, 0, 0.7], [S.slab, 3, 0.2], [S.sail, 4, 0.5], [S.shell, 5, 0, 0.45]], yard: [M.paving, M.garden] },
  { walls: [M.shell, M.plasterA], roofs: [M.shell, M.canvas, M.garden], shapes: [[S.sail, 5, 0.45], [S.bubble, 4, 0, 0.7], [S.shell, 4, 0, 0.5], [S.canopy, 2], [S.park, 2, 0, 0.6]], yard: [M.paving, M.garden] },
  { walls: [M.shell, M.coralB], roofs: [M.canvas, M.shell, M.peopleB], shapes: [[S.sail, 6, 0.4], [S.bubble, 4, 0, 0.7], [S.canopy, 3], [S.needle, 1, 0.75], [S.park, 4, 0, 0.6]], yard: [M.garden, M.paving] },
]

const FASHIONS: Readonly<Record<number, readonly Fashion[]>> = {
  [FAMILY.riverstone]: RIVERSTONE,
  [FAMILY.sandcourt]: SANDCOURT,
  [FAMILY.frostholm]: FROSTHOLM,
  [FAMILY.tidewright]: TIDEWRIGHT,
  [FAMILY.deepglow]: DEEPGLOW,
}

export const fashionOf = (family: number, era: number): Fashion => FASHIONS[family][era]

export function pick<T>(list: readonly T[], seed: number): T {
  return list[seed % list.length]
}

export function shapeOf(fashion: Fashion, seed: number, tall: number): number {
  const fits = fashion.shapes.filter(([, , from = 0, to = 1]) => tall >= from && tall <= to)
  let at = (hash32(seed, 0x7368) / 4294967296) * fits.reduce((n, s) => n + s[1], 0)
  for (const [shape, share] of fits) {
    at -= share
    if (at < 0) {
      return shape
    }
  }
  return fashion.shapes[0][0]
}
