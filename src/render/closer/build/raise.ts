import { stampPole, type Field } from '../land/field'
import { M } from '../mats.constants'
import { px, py, upTo, type Body } from './body'
import { bubble, canopy, crystal, needle, sailTower, slab, spire, terraces, tower, works } from './highrise'
import { cottage, courtyard, cube, dome, longhouse, park, raft, roundHut, row, shell, stave, stilt, tent, townhouse, turf, windTower } from './houses'
import { SHAPE } from './shapes.constants'
import { glasshouse, pods, stacks, steep, tanks, villa, warehouse } from './trade'

const BUILD: Readonly<Record<number, (f: Field, b: Body) => void>> = {
  [SHAPE.tent]: tent, [SHAPE.roundHut]: roundHut, [SHAPE.longhouse]: longhouse, [SHAPE.cottage]: cottage, [SHAPE.townhouse]: townhouse, [SHAPE.cube]: cube, [SHAPE.dome]: dome, [SHAPE.windTower]: windTower,
  [SHAPE.stave]: stave, [SHAPE.turf]: turf, [SHAPE.stilt]: stilt, [SHAPE.raft]: raft, [SHAPE.shell]: shell, [SHAPE.courtyard]: courtyard, [SHAPE.row]: row, [SHAPE.works]: works, [SHAPE.slab]: slab, [SHAPE.tower]: tower,
  [SHAPE.terraces]: terraces, [SHAPE.sail]: sailTower, [SHAPE.crystal]: crystal, [SHAPE.spire]: spire, [SHAPE.park]: park, [SHAPE.bubble]: bubble, [SHAPE.needle]: needle, [SHAPE.canopy]: canopy,
  [SHAPE.warehouse]: warehouse, [SHAPE.stacks]: stacks, [SHAPE.tanks]: tanks, [SHAPE.villa]: villa, [SHAPE.steep]: steep, [SHAPE.pods]: pods, [SHAPE.glasshouse]: glasshouse,
}

const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const

/* Raises a house as far as it stands: until it is done, poles of a scaffold keep a little ahead of its walls. */
export function raise(f: Field, b: Body, shape: number): void {
  BUILD[shape](f, b)
  if (b.rise < 1) {
    for (const [a, d] of CORNERS) {
      stampPole(f, { x: px(b, a, d), y: py(b, a, d), floor: b.floor }, upTo(b, 5) + 3, M.scaffold, b.owner)
    }
  }
}
