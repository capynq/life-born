import { hex, type RGB } from '../../base/math'

/* The sheet of a moving hint in cells: the key to the left, the stage to the right; how far apart they are, and how often a second it is drawn anew. */
export const SHEET = { w: 98, h: 46, pad: 3, key: 31, round: 4, hz: 14 } as const
export const STAGE = { x: 36, y: 3, w: 59, h: 40 } as const

/* How it stands by its thing: so far over it, so far from the edges of the picture, clear of the line of keys above and of her sill below, and how strongly it covers what is behind it. */
export const FRAME = { over: 9, rim: 6, top: 30, foot: 42, a: 0.94, tail: 5 } as const

/* A wheel that is rolled toward the hand: how many rows and beats it takes in one film, and the two tips under it. */
export const TOWARD = { rows: 9, beats: 6, half: 3, apart: 4, high: 13 } as const

/* The whole system in a film, from its sun: how far out each world goes round, where on its way it is, how large, and which. */
export const ROUNDS = [{ r: 7, a: 2.5, s: 1, is: 'lava' }, { r: 13, a: -0.5, s: 2, is: 'temperate' }, { r: 18, a: 3.7, s: 2, is: 'gas-giant' }] as const

/* Those rounds are seen a little from the side. */
export const FLAT = 0.8

/* For calm eyes a film is two still pictures, each so many seconds. */
export const CALM_S = 1.6

export const PAPER: RGB = [11, 14, 28]
export const EDGE: RGB = [92, 106, 150]
export const SKY: readonly RGB[] = [[8, 10, 24], [15, 18, 40]]
export const STAR: RGB = [206, 216, 246]
/* The stars of the map in the films: where, how large, and their light. */
export const STARS: readonly (readonly [number, number, number, RGB])[] = [[8, 9, 2, hex('#ffd9a0')], [27, 30, 1, hex('#cfe0ff')], [46, 12, 2, hex('#fff1c8')], [51, 33, 1, hex('#ffb38a')], [18, 20, 1, hex('#e4ecff')], [36, 5, 1, hex('#dfe6ff')]]
export const LAND: readonly RGB[] = [hex('#4b4354'), hex('#574c5a'), hex('#665862')]
export const WARM: RGB = [255, 214, 130]
export const WATER: readonly RGB[] = [[30, 84, 138], [58, 138, 190], [150, 212, 236]]
/* Beside water in the films, and snow under her fire. */
export const GREEN: RGB = hex('#5d7a4c')
export const SNOW: readonly RGB[] = [hex('#a9b6cc'), hex('#c8d4e4')]
export const BLUE: RGB = [130, 236, 232]
/* The line with the hook. */
export const ROPE: RGB = hex('#e8d29a')
export const CORD: RGB = [176, 186, 214]
export const CLIFF: readonly RGB[] = [hex('#17131f'), hex('#2b2433')]
export const SMOKE_INK: RGB = [226, 222, 230]
/* A station in the films: how high its hull stands, its plates, its lit edge, its rust, and what is behind a gap in it. */
export const DECK = { top: 35, plates: [hex('#262c42'), hex('#454e6b'), hex('#566080')], edge: hex('#93a0c4'), rust: hex('#8a4f30'), hollow: hex('#0a0c18') } as const
export const HUT: readonly RGB[] = [hex('#c9a05a'), hex('#7d5a3a')]

/* What one wears who was made someone. */
export const CRAFT = { c: hex('#d0704f'), d: hex('#924e37') } as const satisfies Record<string, RGB>

/* The big ship of the films on the ground: her length in cells and how she stands there; the sunlight on her. */
export const LANDER = { len: 33, w: 50, h: 46, heading: -0.42, sun: { x: -0.45, y: -0.35, z: 0.8 } } as const
/* Where her hatch is, and her hurt engine. */
export const HATCH = { x: 0, y: -3 } as const
export const WOUND = { x: -11, y: -5 } as const
