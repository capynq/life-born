/* A dry spark at the nozzle: one in so many seconds, of so many grains, each alive this long. */
export const SPARK = { every: 0.62, grains: 7, lifeS: 0.42, fast: 34, most: 24 } as const

/* The engine wakes: how long one holds the key, where in that time it coughs, when it does so by itself, and how long its light goes out over space. */
export const KINDLE = { holdS: 1.1, coughs: [0.28, 0.62], selfS: 16, ringS: 0.9, ring: 0.3, embers: 26, turn: 0.22, sinks: 1.4 } as const
