import { C } from './palette'

/* The body a galaxy keeps behind its real stars once its paint has gone (LB-140): soft gas in the cloud layer and faint points of its own light. Sizes are in art pixels, lengths in radii of the painted form. */

/* The radius whose sprite the body is read from (the largest there is), and the side of the table it is boiled down to. */
export const BODY_SPRITE_PX = 120
export const BODY_TABLE = 96
/* The rows of a table, and of the tile of clouds, made in one frame. */
export const TABLE_ROWS = 12
export const WISP_ROWS = 6
/* The body is asked for from this diameter on screen; it comes in over BODY_IN_PX as the paint goes, and once its table is made, over BODY_EASE_S. */
export const BODY_ASK_PX = 100
export const BODY_IN_PX: readonly [number, number] = [120, 260]
export const BODY_EASE_S = 0.8

/* Light to gas: old and new light are lifted by a power so that the faint outer arms show, and the middle is held down. Arms and lumps keep `arms` of themselves over the light round them: they come from the seed and no real stars stand on them, so they are haze. */
export const GAS = { power: 0.95, old: 1.5, young: 2.1, still: 1.1, knot: 1, coreAt: 0.3, coreKeep: 0.4, lit: 1.9, arms: 0.55 } as const
export const GAS_OLD: readonly number[] = [0.95, 0.6, 0.36]
export const GAS_DEEP: readonly number[] = [0.95, 0.54, 0.29]
export const GAS_YOUNG: readonly number[] = [0.36, 0.52, 1]
export const GAS_KNOT: readonly number[] = [0.95, 0.36, 0.7]
export const GAS_KNOT_BLUE: readonly number[] = [0.6, 0.78, 1]
/* How a galaxy's light is gathered to its middle, `core` strong there and falling to `out` by exp(-(distance / wide) squared): a young one full of gas keeps the sky between its stars near black, an old round one is dense and warm at its core and thin outside. */
export interface Gather {
  core: number
  out: number
  wide: number
}
export const GATHER_YOUNG: Gather = { core: 1.2, out: 0.14, wide: 0.2 }
export const GATHER_BALL: Gather = { core: 2.6, out: 0.4, wide: 0.3 }
/* The clouds in it: a tile of soft noise `size` cells wide, made of `octaves` sizes of clouds and bent by itself by `warp` cells. Two sizes of the tile show at a time, the smaller at least `tile` pixels wide, each turned by TILE_TURN from the last so that no repeat is seen. They are cut from `dark` to `dark + range` of the noise, weak in the middle and in a smooth ball. */
export const WISP = { size: 128, knots: 4, octaves: 4, warp: 15, tile: 260, dark: 0.3, range: 0.42, low: 0.22, high: 1.75, middle: [0.04, 0.34], ball: 0.75 } as const
export const TILE_TURN = 1.17
/* The light past the body, thinning out to nothing at the reach: how much of it always shows and how much when the galaxy is pointed at or chosen, more from afar (`far`) where the paint does not brighten; `shape` is how far the reach of its real stars bends the form's own round edge. It is held to `inside` of itself in the middle and is whole from `full` of the way out, so that the clouds keep their depth. */
export const EDGE = { rest: 0.12, lit: 0.42, far: 0.7, shape: 0.6, least: 1.25, most: 1.9, inside: 0.35, full: 0.7 } as const

/* The light where the form and the stars do not agree (galaxyCrowd): a grid over `span` radii each way, each star spread by `soft` radii, no crowd counted as fewer than `few`. The form is trusted from inside[1] of its stars within it and off[0] radii between the two middles, not at all at the other ends; EASE_S to follow a new reading. `home` is how far off the outline's middle may lie before the light round the galaxy moves over to it, and `far` how far that light may then reach. */
export const CROWD = { side: 40, span: 4, soft: 0.42, few: 5, light: 0.62, power: 0.8, inside: [0.35, 0.72], off: [0.15, 0.6], home: [0.2, 0.7], far: 3.2 } as const
export const CROWD_EASE_S = 1.5

/* Points of the body: a grid of cells fixed to the galaxy, one point a cell, a finer grid coming in as a cell opens from MOTE_IN_PX[0] to [1]. */
export const MOTE_IN_PX: readonly [number, number] = [5, 10]
export const MOTE_FROM_PX: readonly [number, number] = [230, 420]
export const MOTE_COARSEST = 3
export const MOTE_SALT = 0x40de
/* The empty pixels a point keeps between itself and anything real. */
export const MOTE_MARGIN = 2
export const MOTE = { gain: 1.6, power: 0.75, lit: 1.3, steps: [0.12, 0.42] } as const
/* Their tones, faint to bright: single pixels never brighter than navy, and so darker than the pixel each real thing is known by. */
export const MOTES_OLD: readonly number[] = [C.abyss, C.crust, C.maroon]
export const MOTES_YOUNG: readonly number[] = [C.abyss, C.oceanDeep, C.navy]

/* The mark of a lit galaxy with Nebulae off (galaxyMark): light to the share of pixels it lays, `most` at the very most, with `gain`, so that sky always shows through, `pad` art pixels added to its reach so that the smallest galaxy still shows it, the light round one under small[1] pixels of radius up to `smallGain` times as strong, and its points this much further lit; blue pixels and warm ones are laid among each other about `blueAt` of blue in the light. */
export const MARK = { most: 0.5, gain: 1.3, pad: 12, motes: 3, blueAt: 0.5, mingle: 0.4, small: [50, 200], smallGain: 1.5, tileStep: 128 } as const
export const MARK_OLD = C.maroon
export const MARK_YOUNG = C.navy
