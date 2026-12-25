/* The stream that carries a ship whose engine is out: how many threads of light, how far along and to the sides they reach in shares of the picture's height, and how long and bright each is. */
export const STREAM = { threads: 96, along: 1.7, aside: 0.5, long: 15, bright: 0.34, bend: 0.035, turns: 0.9 } as const

/* How fast it goes in shares of the picture's height a second: while the universe grows, and where she falls toward her star. */
export const PACE = { drift: 0.13, fall: 0.42 } as const

/* Its light comes up with the first gas, in seconds after the burst. */
export const RISE = { from: 7, to: 14 } as const

/* A dry spark at the nozzle: one in so many seconds, of so many grains, each alive this long. */
export const SPARK = { every: 0.62, grains: 7, lifeS: 0.42, fast: 34, most: 24 } as const

/* The engine wakes: how long one holds the key, where in that time it coughs, when it does so by itself, and how long its light goes out over space. */
export const KINDLE = { holdS: 1.1, coughs: [0.28, 0.62], selfS: 16, ringS: 0.9, ring: 0.3, embers: 26, turn: 0.22, sinks: 1.4 } as const
