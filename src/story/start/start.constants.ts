/* So many seconds after the burst, while its fire still covers everything, the years begin to go by as fast as the machine makes them. */
export const RUNS_AT = 1

/* While she waits the clouds follow the universe at so many seconds a look. */
export const LOOKS_S = 0.25

/* The box of the universe against the picture's width: a little more than whole in the burst, nearer while she drifts, nearer again as she leaves for her star. `leans` is how it follows her own size; `aside` where the thickest light stands on the picture, from its middle. */
export const VIEW = { whole: 1.04, nearer: 2.3, drifts: 1.8, from: 4, to: 13, leans: 0.35, eager: 0.9, follows: 0.22, aside: { x: 0.27, y: -0.2 } } as const

/* The clouds come up out of the dark once the fire is thin. */
export const DAWN = { from: 3.5, to: 9 } as const

/* The fire is painted in cells so many of the picture's wide, for it covers everything and moves fast; `cools`: how much brighter than what goes out just now a cell must be to have all its colour. */
export const FIRE = { cell: 2, cools: 0.42 } as const

/* What is left of the fire goes out, in seconds after the burst. */
export const EMBERS = { from: 3.6, to: 7.5 }

/* She falls into the waiting point: from where the menu's picture leaves her, in shares of the picture, and how long that takes. */
export const FALL = { x: 0.2, y: 0.31, heading: -0.16, length: 81, lastsS: 3.4, swirl: 1.5, waitS: 0.35 }

/* The burst throws her out and at the viewer; then the view has caught up with her. `rest` is how long she is when her star has her, in cells of a picture 450 high. */
export const THROWN = { atS: 0.3, outS: 2.6, reach: 0.34, way: -0.62, backFrom: 2.2, backTo: 8, least: 2, rest: 17, turn: 0.6 } as const

/* The wheel while she drifts: how long she is in shares of the picture's height, at first, from nearest and from farthest; what a notch does; how softly it follows and how fast at most (in e-folds a second); how soon it gives back what went over an end. */
export const NEARER = { first: 0.6, most: 1.5, least: 0.085, notch: 0.17, eager: 6, fastest: 2.6, over: 0.1, back: 5, window: { from: 0.7, to: 1.35 }, wide: 0.83 } as const

/* Near enough to be drawn as a body, from so many cells to so many; how soon that goes over. */
export const DETAIL = { from: 24, to: 38, eager: 2.5 } as const

/* The light about her: the fire's at first, then that of the clouds. */
export const GLEAM = { fire: { from: 2.5, to: 7.5 }, bright: 1.15, least: 0.62, clouds: 0.5, eager: 0.8 } as const

/* She has her star: her lamps come on, and the view draws back from her until the stars are there. In seconds; the keys come once the bar is gone. */
export const WAKES = { lastsS: 3.4, lampsS: 0.9, dips: [0.2, 0.42], drawsFrom: 0.9, barGoes: 0.8, keysFrom: 1.4 } as const
/* Her star is gone and she drifts again: the view comes to her in so many seconds. */
export const COMES_S = 3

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
