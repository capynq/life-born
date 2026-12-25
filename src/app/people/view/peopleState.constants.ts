/* How long (ms of wall time) a state and its line stay on the people's card at least, whatever the clock does. */
export const STATE_DWELL_MS = 4000

/* How long (ms) stars won or lost are news: the arrow beside the count, the words and the key go together. */
export const TIDE_MS = STATE_DWELL_MS

/* One danger is one: it is over once the people have been out of it this long (ms of wall time), and only then can the clock be slowed for the next. */
export const DANGER_OVER_MS = 12_000

/* A sun that fails is their trouble while they hold no more than this many stars. */
export const ONE_WORLD = 1

/* How long (ms) the "ask me" switch stands on what the player pressed while the sim's answer is on its way. */
export const ASK_WISH_MS = 3000

/* An end this near turns the card red. Any limit from 15 to 60 Myr finds the same ends. */
export const NEAR_YEARS = 30e6

/* An end this near is in sight, in amber: as far ahead as the frame's own twilight flag looks (TWILIGHT_YEARS). */
export const SIGHT_YEARS = 100e6

/* The time left is told in these steps; under ANY_MOMENT it is "any moment". */
export const NEAR_STEPS = [5e6, 10e6, 20e6, NEAR_YEARS] as const
export const ANY_MOMENT = 2e6

/* How long (ms of wall time) a people that came through a brink says so in amber; after that it is one of their traits. */
export const CAME_THROUGH_MS = 10_000

/* How long (ms) after the end the clock the game slowed stays slow, and how long it stands on each stop on its way back. */
export const END_BACK_MS = 5000
export const CLIMB_STEP_MS = 350
