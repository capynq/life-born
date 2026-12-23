import { BIOME, BIOME_SHADE_BASE } from '../../surface/biomes'
import { TERRAIN } from '../../surface/terrain'
import { STAGE } from '../../systems/civ/config'
import { ERA } from '../../systems/world/config'
import { C } from '../palette'
import { YOUNG_FOREST, YOUNG_RAINFOREST } from '../relief/landCodes.constants'
import { WORLD_MARK } from '../worldInk'

/* The lights of a people's towns on the night side of their world (LB-134): small, warm and still. */
export const LIGHT = { out: 0, dim: 1, warm: 2, core: 3 } as const
export const LIGHT_INK: readonly number[] = [0, WORLD_MARK.crownDark, WORLD_MARK.night, WORLD_MARK.traffic]
/* How much each glows into the pixels about it. */
export const LIGHT_GLOW: readonly number[] = [0, 0.1, 0.2, 0.34]
export const ROAD_INK = C.rust
/* The ground's night over water: a town's outskirts stop at the shore. */
export const WATER_NIGHT = C.abyss
export const TOWN_DAY = C.haze
export const TOWN_DAY_CORE = C.mist

/* How far a town reaches, in radii of the globe, by its people's age, and its brightest light. */
export const AGE_LOOK: readonly { reach: number; top: number }[] = (() => {
  const t: { reach: number; top: number }[] = []
  t[ERA.camps] = { reach: 0.3, top: LIGHT.dim }
  t[ERA.villages] = { reach: 0.6, top: LIGHT.dim }
  t[ERA.kingdoms] = { reach: 1, top: LIGHT.warm }
  t[ERA.earlyModern] = { reach: 1.08, top: LIGHT.warm }
  t[ERA.industrial] = { reach: 1.14, top: LIGHT.core }
  t[ERA.space] = { reach: 1.2, top: LIGHT.core }
  t[ERA.interstellar] = { reach: 1.35, top: LIGHT.core }
  t[ERA.mega] = { reach: 1.45, top: LIGHT.core }
  return t
})()
/* A town of size 1 reaches this far; each doubling adds the same share again, between two steps of size. */
export const TOWN_REACH = 0.018
export const REACH_PER_DOUBLING = 0.19
export const LEAST_GRADE = -3
export const MOST_GRADE = 7
/* The parts of a town lit warm, and at its core, counted from the middle. */
export const WARM_SHARE = 0.4
export const CORE_SHARE = 0.1

/* The k-th light of a town stands this many pixels from its middle, times k to this power: close at the core, scattered outside. */
export const SPREAD_PX = 0.95
export const SPREAD_POWER = 0.62
export const MOST_LIGHTS = 96
/* Each light stands a little out of line: this much nearer at least, this much further by turns, and this far round. */
export const SPREAD_LEAST = 0.82
export const SPREAD_LOOSE = 0.36
export const SPREAD_TURN = 0.5
/* The turn from one light to the next, and the steps that share out their order, distance and way evenly. */
export const GOLDEN = Math.PI * (3 - Math.sqrt(5))
export const GOLDEN_SHARE = 0.61803398875
export const PLASTIC = 0.7548776662
export const TWIST = 2.3
/* A town is a round this flat at its flattest. */
export const FLATTEST = 0.6
/* A town smaller than its class shows from this radius of the globe. */
export const CLASS_FROM_R = [30, 12, 8, 8] as const
export const DAY_FROM_R = 48
export const DAY_FROM_LIT = 0.12
/* The dusk over which a town lights up, from its middle outward. */
export const LIGHTS_ON = 0.02
export const LIGHTS_FULL = -0.14
export const FACING_FROM = 0.08
/* Cloud this thick over a town dims it one step, and this thick two. */
export const VEILED_FROM = 4
export const HIDDEN_FROM = 34

/* Roads are strings of faint lights between large towns, from the industrial age on. */
export const ROAD_CLASS = 2
export const ROAD_STEP = 0.012
export const ROAD_GAP_PX = 3.2
export const ROAD_FROM_R = 56
/* Salts of a town's own shape, of the scatter's towns and of the cells its people have cleared. */
export const SHAPE_SALT = 0x71c5
export const SCATTER_SALT = 0x2b9d
export const FIELD_SALT = 0x4e17

/* What a stage of the civilisation lights its towns like, where its map is not known. */
export const ERA_OF_STAGE: Readonly<Record<number, number>> = {
  [STAGE.settled]: ERA.kingdoms,
  [STAGE.worldwide]: ERA.industrial,
  [STAGE.spacefaring]: ERA.space,
  [STAGE.starfaring]: ERA.interstellar,
  [STAGE.inward]: ERA.interstellar,
}
/* The sizes of scattered towns: from the least by the square of a throw, on a bright cell and any other, and a colony's by the throw itself. */
export const SCATTER_SIZE = { bright: [12, 60], other: [0.4, 6], colony: [0.5, 1] } as const
/* How many sets of towns, and of fields, are kept to be found again. */
export const SITES_KEPT = 12
export const FIELDS_KEPT = 8
/* Draws over which a changed set of towns takes over from the one before. */
export const TAKE_OVER = 24

/* Farmland: how far round a town of each size its fields run, in cells of the map, and how whole they are at the edge. */
export const FIELDS_AROUND = [0, 1, 2, 3] as const
export const FIELDS_WHOLE = 0.9
export const FIELDS_EDGE = 0.35
/* The ground that grows something. */
export const FARMABLE: ReadonlySet<number> = new Set<number>([TERRAIN.lowland, YOUNG_FOREST, YOUNG_RAINFOREST, ...[BIOME.grassland, BIOME.shrubland, BIOME.savanna, BIOME.temperateForest, BIOME.rainforest, BIOME.wetland].map((b) => BIOME_SHADE_BASE + b)])
/* Towns of this class and up have fields, so a hamlet that comes or goes bakes no ground. */
export const FIELDS_CLASS = 1
/* Draws a globe's fields stay as they are after a change. */
export const FIELDS_REST = 48
/* The share of those fields a people of each age has cleared. */
export const CLEARED: readonly number[] = [0, 0.1, 0.4, 0.65, 1, 1, 0.9, 0.8]
