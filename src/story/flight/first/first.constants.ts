/* Her first way, to the world that is ringed for him before he ever stood on a ground. She lies so many cells `run` outside the reach of his key, `sides` places round that world are looked at, and of them the clearest is taken: room about other worlds in their radii, their moons, the sun, and beside a belt; `tall`: rather beside it than over or under it, `ahead`: rather where the world comes toward her on its round; `across` and `up`: so far off, its far rim included, the view still takes in both. While she lies there others go on their rounds: she `slides` round it out of their way, so many radians a second, where `feels` farther on it is clearer. */
export const BEGINS = { run: 700, sides: 72, worlds: 3.6, moons: 6, sun: 3.4, belt: 1.15, tall: 0.5, ahead: 0.35, blocked: 4, across: 1600, up: 860, slides: 0.09, feels: 0.04 } as const

/* How fast she goes there, in cells a second: `near` within his reach, `far` once she is `fades` cells outside it, and farther off, her nose on it, faster by `back` of what is left, and turned away from it, once she is that far off, only `astray` of that pace; from `ends` on she rests against space again and not against that world. With his hand off the key she loses only so much of what she would lose elsewhere. */
export const WAY = { near: 66, far: 100, fades: 320, ends: 1500, astray: 0.4, back: 0.2, glides: 0.45 } as const

/* A turning key stops her on the right course: under her engine what she drifts aside dies away by `dies` a second, and a world is met so many seconds ahead at most. She swings out by `settles` a second. Nearer to it than `on` she is on it already, and pressed within `about` of it, to the other side, the key turns her gently; `past`: no farther behind it is still a crossing. */
export const STOPS = { dies: 2.4, leads: 8, settles: 11, on: 0.06, about: 0.6, past: 1 } as const

/* While her engine is out a key only shakes her nose: so far, and it swings back by so much a second. */
export const COLD = { most: 0.24, back: 3.2 } as const

/* The view takes in both of them: so many cells free at its sides, above and below, and never farther drawn back than `least`; how soft it comes and goes. */
export const BOTH = { side: 58, top: 44, foot: 78, least: 0.36, eager: 1.6 } as const
