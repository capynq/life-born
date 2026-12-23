/* The fine threads of a cloud seen from close by (deathDetail.ts). */
export const TILE = 512
export const TILE_CELLS = 32
/* Rows of the tile made a frame. */
export const TILE_ROWS = 24
export const THREADS = { bend: 1.7, power: 5, second: 0.3, bendAt: { z: 9.5, seed: 5 }, firstAt: { z: 3.5, seed: 77 }, secondAt: { z: 21.5, seed: 33 } } as const
/* Octaves are fixed to the cloud: this many cells to its radius in the first, twice as many in each next. */
export const CELLS = 3
/* How large an octave's cells are on the screen, in art pixels, as it comes in, stands and goes: the finest threads are a pixel or two wide at every zoom. */
export const FINE_CELLS: readonly [number, number, number, number] = [4.5, 9, 10, 18]
/* The broad ones, which break up the wide smooth gas of a painting drawn many times its size. */
export const BROAD_CELLS: readonly [number, number, number, number] = [18, 40, 90, 260]
export const DETAIL_FROM_PX: readonly [number, number] = [70, 170]
export const BROAD_FROM_PX: readonly [number, number] = [260, 620]
/* Between these a strand multiplies the painted gas. */
export const FINE_GAIN = { least: 0.22, most: 3.2 } as const
export const BROAD_GAIN = { least: 0.15, most: 3 } as const

/* From this radius on the painting is so much enlarged that it is read every fourth pixel and drawn smoothly in between; the threads stay sharp. */
export const WIDE_FROM_PX = 330
export const WIDE_BLOCK = 4
/* Panning inside a cloud makes this many pixels more on the side the view moves to, in whole blocks, and lets go of what it passed once it holds this many times the view. */
export const REGION_PAD = 32
export const REGION_MOST = 1.6
/* A step that would make more than this share of the view is a jump. */
export const REGION_STEP = 0.4

/* From inside, the gas opens round the dead star, in world units, so the star and its planets stand in clear space. */
export const CLEARING: readonly [number, number] = [1.6, 9]
export const CLEARING_SHARE: readonly [number, number] = [0.1, 0.5]
export const CLEARS: readonly [number, number] = [0.45, 1.1]
/* Threads thicker than this, of 255, press on towards the most without ever flattening out at it. */
export const PRESS_FROM = 170
export const PRESS_BY = 90
/* The edge between hot and cold gas frays along the threads. */
export const HUE_FRAY = 2.4
/* Seen from inside, faint gas fills the whole cloud, the hollow of its painting too: its strength, how far out it reaches as shares of the radius, and the wide patches of hot and cold in it. */
export const MIST = 0.34
export const MIST_IN_PX: readonly [number, number] = [330, 600]
export const MIST_TO = 0.72
export const MIST_FADES = 0.45
export const MIST_HUE = { scale: 0.3, from: 0.05, to: 0.5 } as const
export const OFFSET_SALT = 0x6f66
/* A block this hot or this cold at all its corners is all of one colour. */
export const ALL_HOT = 0.04
export const ALL_COLD = 0.96
