/* The burst has the stage so long, in seconds. Then the universe runs, in the game's own seconds a second, and ever faster: so much is gained each second, up to the most. */
export const RUN = { afterS: 6.5, gains: 5, most: 40 }

/* The box of the universe against the picture's width: a little more than whole at first, and how much nearer the view has come when the stars are there. */
export const VIEW = { whole: 1.04, nearer: 2.3, from: 20, to: 350, eager: 0.5, heartEveryS: 1, follows: 0.4 }

/* The gas comes up out of the dark once the fire is thin. */
export const DAWN = { from: 8, to: 19 }

/* The fire is painted in cells so many of the picture's wide: it covers everything and moves fast. */
export const FIRE_CELL = 2

/* What is left of the fire goes out, in seconds after the burst. */
export const EMBERS = { from: 12, to: 18.5 }

/* She falls into the waiting point: from where the menu's picture leaves her, in shares of the picture, and how long that takes. */
export const FALL = { x: 0.2, y: 0.31, heading: -0.16, length: 81, lastsS: 3.4, swirl: 1.5, waitS: 0.35 }

/* The burst throws her out and at the viewer; then the view catches up with her. */
export const THROWN = { atS: 0.3, outS: 1.5, reach: 0.3, way: -0.62, backFrom: 3.5, backTo: 15, least: 2, large: 34, rest: 17, spin: 8.5, calms: 4.2, keeps: 0.34, keys: 0.6 }

/* The way down to her star, in seconds; how small the system begins; from when the keys are hers in a kept Story. In a new one they wait for the engine. */
export const ARRIVE = { lastsS: 10, firstS: 0.001, small: 0.0035, aside: 0.55, handsFrom: 0.82, sill: 0.7 }

/* A kept Story goes on: the way down to her star is shorter, and she is this long as it begins. */
export const WAKE = { lastsS: 4.5, length: 17 }

/* The point answers the pointer within so many cells, and how softly. */
export const POINT = { reach: 34, eager: 2.5 }
export const TILES_MS = 4

/* The keys that press the Singularity as a click does. */
export const PRESS_KEYS = ['Space', 'Enter'] as const

/* Reduced motion: the picture of her star comes up in so many seconds, with no flight to it. */
export const CALM_S = 1.6
