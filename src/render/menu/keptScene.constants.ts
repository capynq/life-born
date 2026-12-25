import { C } from '../palette'

/* The strip shows this share of the box across; a universe without one shows this many units. The window drifts by itself, in shares of its width a second. */
export const KEPT_VIEW = { share: 0.3, plain: 3000, rest: 0.004, wake: 0.016, tallest: 0.3 } as const
/* The window opens where the most stars are: around this many of them, spread evenly over the list, the stars in view are counted. */
export const KEPT_SEEK = { samples: 160 } as const
/* `mean` is the light gas would have if it lay evenly, so a wide old universe is no darker than a young one. `widest`: a cloud's reach in art pixels at most, however near one comes. */
export const KEPT_GAS = { inks: [C.void, C.abyss, C.deep, C.navy, C.indigo, C.teal, C.cyan], gain: 1, full: 6000, most: 0.8, glowFrom: 0.5, glow: 0.12, mean: 1, reach: 1.2, widest: 60 } as const
export const KEPT_STAR = { glow: 0.3, wake: 0.25 } as const
/* A people's home: a cool spark among the warm stars, its four rays swelling and fading at its own moment. Where many lie together one spark stands for its neighbours. */
export const KEPT_HOME = { core: C.white, ray: C.cyan, glow: C.ice, glowAt: 0.9, periodS: 3.4, reach: 3, apart: 9 } as const
/* A Story's ship on its Continue card, in shares of the card's height and width. */
export const KEPT_SHIP = { share: 0.3, shortest: 15, longest: 24, right: 0.02, heading: -0.16, light: -2.2, rest: 0.12, wake: 0.8, sway: 0.03, swayS: 7 } as const
