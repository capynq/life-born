import { gameSecondsOfYears, GAME_MASS_PER_SUN } from '../../systems/star'

export const CRADLE = {
  /* A sun-like host, by mass in game units. */
  minMass: 0.75 * GAME_MASS_PER_SUN,
  maxMass: 1.35 * GAME_MASS_PER_SUN,
  /* The pilot's first sleep, which the boots' life must have greened the world within. */
  sleep: gameSecondsOfYears(2e8),
  /* Green this far into that sleep by the forecast, so a draw that runs late still wakes to it. */
  greenBy: 0.75,
  /* Within this of the boots' arrival their first people should have risen (LIFE.carriedMinds). */
  peopleWithin: gameSecondsOfYears(1.2e9),
  /* The least of the map the boots must turn green to be seen, and how close two worlds count as the same. */
  minGreen: 0.01,
  greenStep: 0.05,
  /* The sea the pilot steps into: at least this share of the map is open water, with at least this many cells of open land beside it. */
  minOpen: 0.03,
  minShore: 24,
  /* A neighbour counts as tearing at this share of its distance. */
  tearMargin: 0.5,
  /* A massive body this close may merge with the host or strip it within the first sleep. */
  calmRange: 30,
  /* The run-up, in years: looks start here and come this often. `stageAfter` years past the start, one more thing may be missing (CRADLE_STAGE, in order): a risk to the world or a dry one is taken late, as a later look mostly finds better. */
  searchFrom: 1e9,
  searchEvery: 1e8,
  /* A Story that cannot begin from a universe made already looks from here, and takes any star with a rocky world. */
  earlyFrom: 4e8,
  /* The warmth a rocky world is nearest to a sea at, in kelvin. */
  mildK: 288,
  stageAfter: [0, 2.5e8, 5e8, 7.5e8, 1e9, 1.25e9, 2e9, 2.25e9],
} as const

/* What a cradle had to do without, each stage including those before it: the belt, the giant, a dead rock for the wreck (another world serves), green to be seen (a snowball or a water world), a single sun-like star, an assured future (a people forecast, no massive body close by), and last of all a sea to step into. */
export const CRADLE_STAGE = { all: 0, noBelt: 1, noGiant: 2, anyRock: 3, anyGreen: 4, anyStar: 5, anyFuture: 6, anySea: 7, anyWorld: 8 } as const
