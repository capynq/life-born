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

/* The trip clock (tripClock.ts): wall seconds of one step at most (a stall flies nothing), how fast it closes on a frame year that got ahead of it (a share a second), and a gap it jumps rather than closes (a load, a clock change: this many years plus TRIP_JUMP_S seconds of the pace). */
export const TRIP_STEP_MAX_S = 0.25
export const TRIP_CATCH_PER_S = 3
export const TRIP_JUMP_YEARS = 2
export const TRIP_JUMP_S = 2
/* Above this many years a second no trip lasts long enough to draw from its row (the longest hops are a few years): the clock just follows the frame's year. */
export const TRIP_FAST_RATE = 50
/* The page keeps a trip it has drawn this many years of its own length after its row leaves the table, at most (a recall flying home, a loss's flash). */
export const TRIP_KEEP_SHARE = 1
