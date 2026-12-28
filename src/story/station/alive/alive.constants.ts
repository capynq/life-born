import type { RGB } from '../../base/math'

/* The great wheel behind the house, face on: its middle, how far its floor and its inner wall are from there, how many cabins it is made of, how long one turn takes in seconds, how much of its light it loses by standing behind, its spokes, and where these begin. */
export const WHEEL = { x: 208, y: -56, out: 336, in: 306, cabins: 12, turnS: 76, dim: 0.64, spokes: 6, hub: 40 } as const
/* Its band of cells as it is painted: along the way round, and across from the floor to the inner wall; how many steps its light has. */
export const BAND = { long: 2048, deep: WHEEL.out - WHEEL.in, shades: 8, joint: 9, plate: 24, pane: { every: 15, wide: 9, from: 17, to: 23, dark: 0.3 } } as const
/* From this size down it is a line of lights and no more a band. */
export const LINE = { below: 0.16, share: 0.62 } as const
export const GREENS: RGB = [150, 220, 130]
export const LAMPLIGHT: RGB = [255, 204, 132]

/* The light at the tip of the mast that goes round: how long one turn takes, how far it reaches in cells of the yard and at the least in cells of the picture, and how wide it opens. */
export const BEACON = { turnS: 9, far: 520, least: 30, most: 210, opens: 0.055, a: 0.3, flash: 26 } as const

/* The lamps along the way in: from her clamp to the lit mouth, one after another. */
export const RUNWAY = { x0: -212, x1: -84, y: -13, every: 16, passS: 2.8, wide: 0.13 } as const

/* What breathes out: where, which way, and after how many seconds again. */
export const VENTS = [
  { x: 246, y: -334, dx: 0.5, dy: -1, everyS: 9.5, at: 0 }, { x: -134, y: 13, dx: -0.3, dy: 1, everyS: 13, at: 5 },
  { x: 196, y: 254, dx: 0.4, dy: 1, everyS: 11, at: 3 }, { x: 1642, y: -306, dx: 1, dy: -0.3, everyS: 12, at: 7 },
  { x: 402, y: 118, dx: 1, dy: 0.5, everyS: 15, at: 10 }, { x: 770, y: 240, dx: -0.2, dy: 1, everyS: 14, at: 1 },
] as const
export const PUFF = { lastsS: 3.2, grains: 22, far: 34, spread: 0.55, a: 0.42 } as const

/* The light of her star goes over the sails: how often, for how long, and how wide. */
export const SHEEN = { everyS: 11, overS: 3.4, wide: 15, a: 0.34 } as const

/* Small craft: how long one stays, how long the way is, and how far off it is only a light. */
export const TRIP = { waysS: 13, staysS: 14, low: 150 } as const
/* Where they make fast: under the way in, under the lower way of the slip, and at the roof of the shaft. */
export const PADS = [
  { x: -146, y: 12, under: true, hull: 'pod', everyS: 47, at: 4, from: 'world' },
  { x: 920, y: 241, under: true, hull: 'barge', everyS: 71, at: 31, from: 'world' },
  { x: 430, y: 168, under: true, hull: 'tug', everyS: 59, at: 20, from: 'dark' },
] as const
/* Those that only go by, far behind: how high at both ends, how large, and how long it takes them. */
export const PASSERS = [
  { y0: -520, y1: -430, k: 0.42, everyS: 67, overS: 44, at: 12, left: true, hull: 'barge' },
  { y0: 300, y1: 60, k: 0.3, everyS: 53, overS: 36, at: 40, left: false, hull: 'pod' },
  { y0: -250, y1: -560, k: 0.24, everyS: 41, overS: 30, at: 22, left: false, hull: 'tug' },
] as const
/* Between where these come into being and where they are gone. */
export const SPAN = { x0: -1100, x1: 2300, fades: 0.12 } as const
/* Where the world below lies, from the middle of the yard, seen from its own cells and from afar. */
export const GROUND = { near: { x: 150, y: 400 }, far: { x: 1075, y: 1575 }, g: 0.05 } as const

/* What goes on about a dead station: a panel that hangs by one hinge, what drifts there, a cable that still has a spark in it, and a sail that catches the light. `turns`: how far the panel swings, in radians. */
export const WRECK = {
  watch: {
    swings: { x: 158, y: 96, wide: 30, high: 40, everyS: 15, turns: 0.62, rests: 1.75 },
    knocks: { x: 247, y: -48, dx: 0.86, dy: -0.5, far: 74, everyS: 17, wide: 13, high: 8 },
    sparks: { x: -141, y: 15, everyS: 7.5 },
    glints: [[170, -190], [262, -100], [300, -78]],
  },
  relay: {
    swings: { x: 76, y: 42, wide: 24, high: 32, everyS: 13, turns: 0.5, rests: 1.5 },
    knocks: { x: 4, y: -28, dx: -0.7, dy: -0.72, far: 66, everyS: 16, wide: 12, high: 7 },
    sparks: null,
    glints: [[66, -146], [216, -11], [46, -42]],
  },
  husk: {
    swings: { x: 330, y: 176, wide: 34, high: 44, everyS: 17, turns: 0.5, rests: 1.6 },
    knocks: { x: 536, y: -152, dx: 0.8, dy: -0.6, far: 78, everyS: 19, wide: 14, high: 8 },
    sparks: { x: -141, y: 15, everyS: 9 },
    glints: [[150, -376], [596, -440], [780, -330]],
  },
} as const
/* What broke off and never left: so many pieces, each on a slow round of its own. */
export const FLOTSAM = { n: 9, roundS: [70, 140], far: [90, 330], flat: 0.55, turnS: [16, 40] } as const
export const SPARKS = { n: 11, lastsS: 0.9, flies: 26, a: 0.75 } as const
export const GLINT = { everyS: 8, lastsS: 1.5, long: 9 } as const
/* Who is at home behind the windows: how many are dark, how often one goes by, how long that takes, and how long one who stops looks out. */
export const HOME = { dark: 0.12, everyS: 9, passS: 2.4, looksS: 3 } as const
/* The young tree sways, and small birds go round it. */
export const TREE = { sways: 1.6, roundS: 6.5, birds: 3 } as const
