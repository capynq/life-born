import { C } from './palette'

/* The paths of a pair's stars, drawn as the planets' orbits are but in warmer inks, so a star's path is told from a world's: every other pixel of a quiet line that climbs behind the star. The trail is a share of the turn, by time, so it is long where the star is fast and short where it is slow. */
export const PAIR_PATH_INK = C.maroon
export const PAIR_TRAIL_INK = C.rust
export const PAIR_TRAIL_HOT_INK = C.ember
export const PAIR_TRAIL = 0.14
export const PAIR_TRAIL_HOT = 0.8
export const PAIR_TRAIL_WHOLE = 0.4
/* The line stops this far from a star's edge. */
export const PAIR_PATH_CLEAR_PX = 2
/* A path shorter than this from the centre is not drawn: the star covers it. */
export const PAIR_PATH_LEAST_PX = 3
/* The mark of the common centre stands when both paths are this wide. */
export const PAIR_CENTRE_FROM_PX = 14
export const PAIR_CENTRE_INK = C.rust
/* Baked ellipses kept. */
export const PAIR_PATHS_KEPT = 64

/* The gas a living star spills on its dead partner, from the star to the disc round the dwarf, and across the stream from its bright middle to its edge. */
export const FLOW_INKS = [C.starOrange, C.starYellow, C.starPale, C.ice] as const
export const FLOW_EDGE_INKS = [C.starRed, C.starOrange, C.starYellow, C.cyan] as const
export const FLOW_DISC_INKS = [C.white, C.ice, C.cyan, C.indigo] as const
/* The stream leaves the star at `from` of its radius, there `neck` of it wide to each side, and is `foot` of it wide at the disc; it swings out ahead of the dwarf by `bend` of the way. Clumps run down it, one in `clumpS`; its middle is whole and its edge cover falls to `thin`. */
export const FLOW = { from: 0.86, neck: 0.5, foot: 0.1, fall: 2.6, bend: 0.22, clumps: 4, clumpS: 1.8, middle: 0.55, thin: 0.35 } as const
/* The disc round the dwarf: its radius as a share of the donor's within bounds, how flat it lies, its tilt, its hole and the glow where the gas lands. */
export const FLOW_DISC = { share: 0.62, least: 3.5, room: 0.42, flat: 0.4, tilt: -0.35, hole: 0.3, turnS: 5, arms: 2, glow: 0.5 } as const

/* The one cloud of gas round both stars, laid over them so their own edges sink into it: how far it stands off their discs, how the two lobes melt together, its slow swell, its ragged edge, the arms the stars wind up in it, and the veil it draws over a disc from `veilFrom` of its radius out. */
export const ENVELOPE = { off: 0.55, waist: 0.8, breathS: 9, breath: 0.04, edge: 0.3, ragged: 0.07, arms: 2, wind: 5.5, armS: 7, arm: 0.2, veil: 0.5, veilFrom: 0.72 } as const
export const ENVELOPE_INKS = [C.maroon, C.starDeepRed, C.starRed, C.starOrange] as const
/* Its glow, full up to `fullPx` of reach and thinner beyond; from `goneBy` on the gas covers the view and has none. */
export const ENVELOPE_GLOW = { reach: 1.4, strength: 0.4, fullPx: 24, goneBy: 120 } as const
/* How a depth in the gas from `from` up is kept in a byte, 0 for open sky. */
export const ENVELOPE_DEEP = { from: -0.2, steps: 254 } as const
/* The cloud's picture: its side, the rows made in one drawing, how many are kept, and how finely two clouds are told apart, in steps of the greater disc; large on the screen it is worked out for `cellMost` by `cellMost` pixels at a time at most. */
export const ENVELOPE_BAKE = { size: 192, rows: 16, kept: 8, step: 24, cellMost: 4 } as const
/* Steps in which the cloud keeps its bearings, distances and one wave; a power of two. */
export const TURN_N = 1024
