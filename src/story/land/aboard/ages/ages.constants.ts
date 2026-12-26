/* The sun from its rising to its setting, and the night, lit from the other side. */
export const HOURS = [{ side: 0.12, up: 0.3 }, { side: 0.7, up: 0.52 }, { side: 1.35, up: 0.82 }, { side: 2.45, up: 0.52 }, { side: 3.02, up: 0.3 }, { side: 0.5, up: -0.5 }] as const
export const NIGHT = 5

/* How tall the wood stands at each stage, as a share of its full height. */
export const GROWN = [0, 0.26, 0.5, 0.76, 1] as const

/* Where the parts of a word lie. */
export const WORD = { soft: 18, stuff: 23 } as const
export const PLACE = { reach: 7, shore: 16, cold: 24, mat: 30 } as const
export const COLDEST = 63
export const REACH = { cells: 3, never: 511 } as const
export const SHORE = { steps: 3, zero: 128, most: 127 } as const
export const ORDERS = 128

/* When the wood reaches a place: how much its way from where life began counts, and how much its own chance. */
export const ORDER = { way: 0.66, chance: 0.34, far: 900 } as const

/* How cold a place is: by the land's own frost, its height and chance. */
export const COLD = { frost: 0.45, high: 0.016, chance: 0.55, block: 4, grain: 0.05 } as const
