import { STELLAR } from '../config'
import { C } from './palette'

/* Stars on the map (LB-134, the approved sheet of docs/design/2026-12-22-art-redesign/space). Sizes are art pixels, times wall seconds. */

/* A star's disc by its mass: BASE + PER_DOUBLING px for each doubling, held between the two ends and drawn half a pixel off a whole one, so every disc is round. The heaviest are told by their colour, rays and halo, not by covering their worlds. */
export const STAR_SIZE = { base: 2, perDoubling: 0.61, least: 2.5, most: 5.5 } as const
/* A brown dwarf is no larger than a gas giant, whatever its mass. */
export const BROWN_PX = 1.9
/* Among its worlds a star is drawn larger, the small ones most, so none is smaller than its planets: this at the least, and so much of each pixel it has more on the map. The heaviest are as large there as on the map, so no star shrinks on the way in. */
export const SYSTEM_SIZE = { least: 4.5, share: 1 / 3 } as const
/* Under this radius a star is one pixel; from it the smallest disc. */
export const POINT_BELOW_PX = 1.25
export const SMALLEST_DISC_PX = 1.5
/* A giant's disc as it enters its last stretch of life (the share of its life from `from`), how much it swells to the end, and what a supergiant (from this mass) has more. It grows out of the star it was over the first `grows` of its life, and is at most `scale` times the body's own radius. */
export const GIANT_SIZE = { from: STELLAR.giantFrom, grows: 0.015, scale: 2.5, first: 6.5, swell: 5, heavy: 1.5, heavyFrom: 18 } as const
/* A young star is a small red ball until its first seconds are over, then grows into itself. */
export const YOUNG = { px: 3.5, ink: 3, grownBy: 2 } as const
/* A star shines blue from this heat, the class of ui/starClass.ts. */
export const BLUE_FROM_K = 9000

/* The inks of a ball from its rim to its middle: one step up from RAMP.star, so its own tone is the body. */
export const COOL_INKS = [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white] as const
/* A carbon giant's, dimmed by the soot it stands in. */
export const SOOTY_INKS = [C.crust, C.maroon, C.starDeepRed, C.starRed, C.starRed, C.starOrange, C.starOrange] as const
export const HOT_INKS = [C.steel, C.starBlue, C.starWhiteBlue, C.white, C.white] as const
/* From here on along the star tones a star wears streamers; a cooler one flares. */
export const STREAMERS_FROM = 3.55
export const ORANGE_FROM = 2.2
/* The light along a ball's radius: full to `core`, down by `fall` a radius to `limb`, then steeply to the rim. */
export const BALL_LIGHT = { top: 0.95, core: 0.3, fall: 2.7, limb: 0.66, rim: -0.02, drop: 4.9 } as const
/* How far that light carries a ball along its inks: a cool star keeps its red or orange body, and only from a Sun up is the middle nearly white. */
export const BALL_SWING = { gain: 1.15, dull: 0.55, dullTo: 2.3, warm: 0.72, warmTo: 3, bright: 0.95, small: 0.45, paleFall: 0.62, paleFrom: 3.45 } as const
/* A blue ball along its own inks: its middle ink, how far the light moves it, and how a hotter one shifts. */
export const BLUE_BALL = { mid: 2.05, gain: 1.05, from: 4.4, shift: 0.35 } as const
/* Spots stand this share of the radius off the middle; the largest group needs a radius over `wideFrom`. */
export const SPOT_PLACE = { out: 0.56, wideFrom: 4 } as const
/* The four short rays between a blue star's spikes: where they start, how many pixels, and how many more at the crest. */
export const CORNER_RAYS = { out: 0.72, still: 1, grow: 2 } as const
/* The low arches of a cooler star: how many, their half length in pixels, its spread and growth, their height and what they rise by. */
export const FLARES = { orange: 3, red: 2, spread: 0.8, half: 0.8, vary: 0.8, grow: 0.6, step: 0.25, out: 1.05, rise: 0.9, near: 0.6 } as const
export const STREAMER_INKS = [C.starPale, C.starYellow, C.ember, C.rust] as const
export const SPIKE_INKS = [C.white, C.starWhiteBlue, C.starBlue, C.steel] as const
export const STREAMER_PX = { still: 2, grow: 3 } as const
export const SPIKE_PX = { still: 4, grow: 4 } as const
export const RAYS_PX = SPIKE_PX.still + SPIKE_PX.grow
/* The ways rays run: across, and between those. */
export const ACROSS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
export const ASLANT = [[1, 1], [-1, 1], [1, -1], [-1, -1]] as const
/* Rays come out between these zooms, where the stars of a cluster have parted. */
export const RAYS_ZOOM: readonly [number, number] = [1.2, 4]
/* Decoration starts at this radius. */
export const DRESSED_FROM_PX = 3.5

/* Twinkle: the share of its wave above which a star's light grows, in GROW_STEPS steps. */
export const TWINKLE = { period: 11, spread: 0.4, from: 0.93, halo: 0.15 } as const
export const GROW_STEPS = 2
/* The cover of spots (closeStarLook) from which a star shows one dark spot, and a group. */
export const SPOTS_FROM: readonly [number, number] = [0.015, 0.1]
/* How long a star ages before its spots are read again, sim seconds. */
export const SPOTS_READ_S = 5

/* Looks baked per kind: how many seeds, and how many are kept before the book starts again. */
export const SEEDS = 8
/* Past Z0 a star's rays draw in and are gone at this many times its map size, in WORN_STEPS steps. */
export const WORN_TO = 1.6
export const WORN_STEPS = 4
export const GIANT_SEEDS = 16
export const BOOK_MAX = 4096
/* A giant's cells turn over in this long, in so many steps. */
export const BOIL_S = 26
export const BOIL_STEPS = 16
export const GIANT_CELLS = 7
export const GAS_PX = 4
/* Where a giant's cells stand and how hot they are: the first near the middle, the rest round it. */
export const CELL_PLACE = { winds: 2.4, jitter: 1.2, first: 0.15, from: 0.35, spread: 0.45 } as const
export const CELL_HEAT = { mid: 0.75, swing: 0.35, lag: 2.1 } as const
/* A giant's edge: how far out it may lie, how far in it surely holds, and its slow and quick waves. */
export const LUMPS = { most: 1.06, sure: 0.94, slow: 0.022, quick: 0.03 } as const
/* A giant too large for a sprite: its cells as a picture of so many points across, read between them, and its edge by so many angles. */
export const GIANT_GRID = 65
export const GIANT_ANGLES = 512
/* The plumes of gas off it: the share of the round they take, their cover, and where they darken. */
export const PLUMES = { from: 0.55, cover: 0.62, hot: 0.35 } as const
/* A giant's tone along COOL_INKS: its rim, what the limb adds, and what a cell adds and its lanes take. */
export const GIANT_TONES = { rim: 0.75, limb: 1.45, cell: 1.5, laneWide: 0.16, lane: 0.5, edgeOn: 0.3 } as const
/* Balls and giants over this radius are painted straight to the screen. */
export const SPRITE_MAX_PX = 13.5

/* A halo's reach: `perPx` for each of a star's first `full` pixels and one for each more, so the light of a crowd of blue stars does not run together. */
export const HALO = { base: 4, perPx: 3, full: 5, massBase: 0.3, massGain: 0.4 } as const
export const GIANT_HALO = { base: 6, perPx: 3.2, strength: 0.85 } as const
/* Halos up to this radius are read from a table. */
export const HALO_TABLE_PX = 48

/* A pair is one star until its greater sun is this large. */
export const PAIR_FROM_PX = 3
export const COMPANION_LEAST_PX = 1.5
/* A young star's dust ring and jets. */
export const DISC = { inner: 5, outer: 9.6, flat: 0.32, tilt: 1.1, jetFrom: 4, jetTo: 9 } as const

/* A brown dwarf on the map: its ink as one pixel, its smallest disc from the middle out, and its light. */
export const BROWN_POINT = C.rust
export const BROWN_INKS = [C.starRed, C.ember, C.maroon] as const
export const BROWN_HALO = { base: 3, perPx: 1.6, strength: 0.16 } as const
/* White dwarfs by heat (K), hottest first: their middle, corners and arms; the hottest have longer arms. */
export const DWARF_LOOKS = [
  { from: 11000, ball: { pos: 6, blue: true }, core: C.white, corner: C.ice, arm: C.starBlue, tip: C.steel, halo: C.starBlue },
  { from: 7000, ball: { pos: 5, blue: true }, core: C.white, corner: C.starWhiteBlue, arm: C.haze, tip: -1, halo: C.starWhiteBlue },
  { from: 4800, ball: { pos: 4, blue: false }, core: C.starPale, corner: C.starYellow, arm: C.rockyDust, tip: -1, halo: C.starPale },
  { from: 0, ball: { pos: 2.6, blue: false }, core: C.starYellow, corner: C.starOrange, arm: C.rust, tip: -1, halo: C.starOrange },
] as const
export const DWARF_HALO = { px: 3, strength: 0.35 } as const

/* A lost world: its radius, and its lit edge, terminator, body and night. */
export const ROGUE_LOOKS = {
  rock: { px: 2.5, inks: [C.rock, C.darkRock, C.navy, C.deep] },
  ice: { px: 2.5, inks: [C.ice, C.cyan, C.indigo, C.deep] },
  gas: { px: 3.5, inks: [C.orchid, C.violet, C.plum, C.deep] },
} as const
/* How far round a lost world the light reaches: its edge, its terminator and its dithered body; `limb` is what the rim gains, and a gas world has this many bands. */
export const ROGUE_LIGHT = { edge: 0.92, day: 0.66, dusk: 0.2, cover: 0.6, limb: 0.25, bands: 3.5 } as const
/* The sides its lit edge can face. */
export const LIGHT_TURNS = 16
export const SALT = { twinkle: 0x7e11, boil: 0x3c6e, flare: 60, arch: 80, spot: 31, cell: 20, tilt: 1 } as const
