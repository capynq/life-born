import type { RGB } from '../../base/math'
import type { Lamp } from '../look/lights'
import type { Frame } from '../look/plate'

/* How much of a room one sees with all its lamps out. */
export const SHADE = 2.1
/* The wall opens from the lock on: how many columns a second, how many as it shuts, and how wide its edge is. */
export const SWEEP = { opens: 330, shuts: 700, soft: 34 } as const
/* How long the lamps of a room take, in seconds. */
export const DIMS_S = 0.45

export const FRAMES = {
  lock: { left: -82, top: -44, w: 86, h: 82 }, living: { left: 4, top: -50, w: 176, h: 98 },
  well: { left: 180, top: -104, w: 57, h: 152 }, bridge: { left: 237, top: -50, w: 181, h: 98 },
} as const satisfies Record<string, Frame>
export type RoomName = keyof typeof FRAMES

const WARM: RGB = [255, 206, 138]
const GOLD: RGB = [255, 178, 96]
const COOL: RGB = [196, 222, 255]
const LEAF: RGB = [236, 190, 255]
const NIGHT: RGB = [104, 134, 220]
const RED: RGB = [255, 96, 70]

/* The hanging lamps of the living room, and the small ones over the bridge. */
export const HANGS = [{ x: 78, y: -24 }, { x: 156, y: -26 }] as const
export const SPOTS = [{ x: 262, y: -42 }, { x: 396, y: -42 }] as const
export const RINGS = [-80, -36, 8] as const

export const LIGHTS: Readonly<Record<RoomName, { night: readonly Lamp[]; lamps: readonly Lamp[] }>> = {
  lock: { night: [{ x: -30, y: -22, z: 16, r: 64, c: RED, a: 0.95 }, { x: -16, y: 0, z: 20, r: 60, c: NIGHT, a: 0.6 }], lamps: [{ x: -30, y: -22, z: 26, r: 90, c: WARM, a: 1.35 }] },
  living: {
    night: [{ x: 129, y: -15, z: 18, r: 74, c: NIGHT, a: 1 }, { x: 76, y: 28, z: 12, r: 34, c: GOLD, a: 0.8 }, { x: 164, y: 14, z: 12, r: 42, c: LEAF, a: 1 }],
    lamps: [...HANGS.map(({ x, y }) => ({ x, y: y + 6, z: 34, r: 110, c: WARM, a: 1.15 })), { x: 16, y: -30, z: 20, r: 70, c: GOLD, a: 1.1 }],
  },
  well: { night: RINGS.map((y) => ({ x: 208, y, z: 22, r: 58, c: COOL, a: 0.9 })), lamps: [] },
  bridge: { night: [{ x: 326, y: -4, z: 26, r: 110, c: NIGHT, a: 1.1 }, { x: 398, y: 18, z: 12, r: 44, c: COOL, a: 0.9 }], lamps: [...SPOTS.map(({ x, y }) => ({ x, y: y + 6, z: 30, r: 104, c: WARM, a: 1.15 })), { x: 326, y: 40, z: 22, r: 70, c: GOLD, a: 0.7 }] },
}
