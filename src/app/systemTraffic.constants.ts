import { PATTERN } from '../systems/civ/patterns'
import { STAGE } from '../systems/civ/config'

/* The rules of in-system traffic (LB-133 step 6). Who has craft and how many is read from real fields: the civ's stage, its pattern, its ring, its swarm and its P. */

/* How far a people's hops reach by stage: none before the space age; the seat's moons and its nearest worlds once spacefaring; every world of the system once starfaring or turned inward. */
export const HOPS_BY_STAGE: Readonly<Record<number, number>> = {
  [STAGE.spacefaring]: 1,
  [STAGE.starfaring]: 2,
  [STAGE.inward]: 2,
}

/* Craft a hop lane carries at once by stage, before the pattern's multiplier: the system's hop craft are this times its hop lanes, rounded, nearest lanes first: a space-age seat has one on each of its two lanes, a starfaring home two on each (one out, one back). */
export const BUSY_BY_STAGE: Readonly<Record<number, number>> = {
  [STAGE.spacefaring]: 1,
  [STAGE.starfaring]: 2,
  [STAGE.inward]: 2.5,
}

/* A pattern's multiplier on the hop lanes: a dark age or a fall empties them, a civil war or a stagnation thins them, a golden age or a boom fills them. */
export const PATTERN_BUSY: Readonly<Partial<Record<number, number>>> = {
  [PATTERN.darkAge]: 0,
  [PATTERN.homeDark]: 0,
  [PATTERN.civilWar]: 0.5,
  [PATTERN.stagnation]: 0.5,
  [PATTERN.homeStagnation]: 0.5,
  [PATTERN.golden]: 1.5,
  [PATTERN.homeGolden]: 1.5,
  [PATTERN.boom]: 1.5,
  [PATTERN.homeBoom]: 1.5,
  [PATTERN.tradeBoom]: 1.5,
}

/* The builders a swarm's stream carries at once per unit of its growth rate, where 1 is the home star's rate at P 1 for a starfaring civ; at least one while it grows, at most MAX_BUILDERS. */
export const BUILDERS_PER_RATE = 6
export const MAX_BUILDERS = 12

/* The most legs of real launches drawn at once, over every system in view. */
export const MAX_LEGS = 16
/* A launch's leg inside its system, from the world to the system's edge (or back), shows for this many wall seconds of its flight: at the start of a departure, at the end of an arrival. */
export const LEG_S = 1.2

/* The Traffic row's arrival counts are read again when the world year crosses a step of this many years. */
export const TRAFFIC_YEAR_STEP = 1000
