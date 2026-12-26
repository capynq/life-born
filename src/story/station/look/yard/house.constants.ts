import type { RGB } from '../../../base/math'
import { SHAFT, SLIP, UPWARD } from '../../plans/yard.constants'
import { LAMP } from '../look.constants'
import type { Lamp } from '../lights'

type Pane = readonly [x: number, y: number, r: number]

const long = Array.from({ length: 13 }, (_, k) => 44 + k * 27).filter((x) => Math.abs(x - SHAFT.x) > 36)

/* The round windows of the house. */
export const PANES: readonly Pane[] = [
  ...long.flatMap((x): Pane[] => [[x, -246, 6], [x, -218, 6]]),
  [40, -118, 9], [78, -118, 9], [116, -118, 9], [120, -10, 7], [148, -10, 7], [280, -10, 7], [262, 100, 8], [300, 100, 8],
]
export const GARDEN = { x: 320, y: -114, r: 33 } as const
export const HALL = { x0: 60, y0: 82, x1: 176, y1: 138 } as const
export const TANKS = [[120, 212, 34], [196, 218, 36], [282, 212, 34]] as const

export const WARMTH: RGB = [255, 200, 124]
const FLOOD: RGB = [226, 226, 236]

/* The lamps along the slip: each a point one sees. */
export const LAMPS: readonly { x: number; y: number }[] = [
  ...SLIP.posts.flatMap((x) => [{ x, y: -286 }, { x, y: 196 }]), ...[640, 920, 1200, 1480].map((x) => ({ x, y: -290 })),
]

/* All that is lit once and for good: the door, the slip, the house, and what falls on the ship. */
export const LIT: readonly Lamp[] = [
  { x: -80, y: -47, z: 14, r: LAMP.r, c: LAMP.c, a: 1.9 },
  ...LAMPS.map((at) => ({ ...at, z: 46, r: 210, c: WARMTH, a: 1.05 })),
  ...UPWARD.map((at) => ({ ...at, z: 16, r: 56, c: LAMP.c, a: 1.7 })),
  ...[20, 350].map((x) => ({ x, y: -170, z: 24, r: 120, c: WARMTH, a: 0.95 })),
  ...[40, 370].map((x) => ({ x, y: 58, z: 24, r: 120, c: WARMTH, a: 0.95 })),
  ...[700, 960, 1220].map((x) => ({ x, y: -34, z: 230, r: 330, c: FLOOD, a: 0.62 })),
  { x: 90, y: -44, z: 26, r: 90, c: WARMTH, a: 1.1 }, { x: 210, y: -352, z: 40, r: 170, c: WARMTH, a: 0.8 },
]
