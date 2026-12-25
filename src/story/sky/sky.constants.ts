import { hex, ramp } from '../base/math'

/* A node of the gas grid every so many cells, and how far past the picture the grid goes. */
export const NODE = 6
export const RIM = 2

/* What each kind of matter brings to the gas: how much, and how far it spreads as a share of the box. */
export const CLOUD = {
  dust: { much: 0.5, wide: 0.017 },
  dark: { much: 0.17, wide: 0.026 },
  star: { much: 0.2, wide: 0.0075 },
  halo: { much: 0.8, wide: 0.02 },
  /* So much matter gives half the light there can be. */
  full: 1.25,
  /* How large one lump may be painted, in nodes. */
  least: 1.6,
  most: 26,
}

/* The grain of the gas: one tile, laid at sizes that double, so that it grows with the view. */
export const GRAIN = { tile: 512, first: 2.5, still: 0.24, gain: 0.95 }

/* Colours from the thinnest gas to the thickest, in three warmths: dark matter's cold, plain gas, gas lit by stars. */
export const COLD = ramp('#05060f', '#090a1c', '#0f102c', '#171540', '#231b56', '#35246c', '#4c2f80', '#694092', '#8c58a2', '#b078ac')
export const GAS = ramp('#05060f', '#0b0a1e', '#160e30', '#281444', '#421a56', '#642362', '#8d3166', '#b84a62', '#dc7560', '#f3ab78')
export const LIT = ramp('#06080f', '#0b1022', '#121b38', '#1c2c54', '#2d4474', '#4a6392', '#7c86a6', '#b8a8a4', '#e8cfa6', '#fff0cc')
export const LEVELS = 256
export const WARMTHS = 12

/* Star colours by mass in suns, and how bright. */
export const STARS = [
  { from: 0, ink: hex('#ff9a62') },
  { from: 0.6, ink: hex('#ffc184') },
  { from: 0.95, ink: hex('#ffe3b0') },
  { from: 1.4, ink: hex('#f4f2ff') },
  { from: 2.2, ink: hex('#c0d6ff') },
  { from: 4, ink: hex('#94b8ff') },
]
export const HOLE_INK = hex('#ffb060')

/* Each star the game holds stands for many: so many faint ones about it, how far out as a share of the box. */
export const CROWD = { count: 15, wide: 0.0062, sets: 32, bright: 0.42 }

/* A new star swells up over so many seconds. */
export const BORN_S = 1.4

/* The faintest, farthest lights behind everything, and what is left of them where no star is to be mistaken for one. */
export const DEEP = { count: 420, tile: 1100, slide: 0.06, least: 0.3 }

/* A lane through the gas: from so near its middle it is empty, and what was in it lies heaped along both sides. */
export const PARTED = { bare: 0.3, heap: 1.25, soft: 0.45, much: 0.9 }
