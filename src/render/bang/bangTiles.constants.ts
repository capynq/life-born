export const FIELD_TILE = 256
export const THREAD_TILE = 512

/* Smooth gas of slopes, not values, so no line of its lattice shows: cells across the tile, then octaves on top. */
export const SMOOTH = { cells: 3, octaves: 3, gain: 0.5, apart: 0.37 } as const
/* Rising cells with dark lanes between them, bent by the smooth field. */
export const BOIL = { cells: 9, bendCells: 12, bend: 0.55, lane: 0.42, billow: 0.75, billowCells: 18 } as const
/* Fine threads for the art pixels. */
export const FINE = { cells: 32, bendCells: 16, bend: 1.3, power: 2.2, second: 0.4 } as const
/* Short wisps: grains drawn out along a smooth flow, `half` steps of `stepPx` either way. */
export const WISP = { flowCells: 5, grains: 128, half: 16, stepPx: 1.7, from: 0.25, over: 2.4 } as const

export const TILE_SEEDS = { smooth: 11, boil: 29, bendX: 47, bendY: 61, billow: 83, fine: 101, fineX: 127, fineY: 149, fineTwo: 163, flow: 211, grain: 227 } as const
