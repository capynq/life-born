import { M } from '../../../render/closer/mats.constants'
import { hex, type RGB } from '../../base/math'
import { LIVELY, SPARKS, WATERY } from '../../hands/things/inks.constants'
import type { Role } from './role'

/* One more of each for so many houses. */
export const KEPT = { huts: 5 } as const

/* Something in his arms: from so near one of them turns to him and waits for it, and so near he must be to hand it over; the turned one stays his as long as he is not this much farther off than another. Seconds it flies, and seconds the one it changed stands there. */
export const HAND = { sees: 62, reach: 32, stays: 14, flies: 0.16, stands: 1.15, from: 12, arc: 8 } as const

/* A hop: how high, how long, and the second and third after it as shares of the first; how long he shines in the colour of what he was given, and how strongly; for one who wants it calm so much of that. */
export const HOP = { high: 9, lasts: 0.4, falls: [1, 0.55, 0.3], shines: 0.34, strong: 0.85, calm: 0.35 } as const

/* Those who run up: how many, from how far, how near they come, how long they stay, and how long after another each hops. They stand in a half ring of so many places, `turn` from each other, open toward the pilot and never where one of them would hide the two. */
export const CHEER = { most: 3, far: 190, ring: 30, stays: [1.1, 2], late: 0.16, places: 5, turn: 0.72, up: 0.8, free: 14 } as const

export const SHINE: Record<Role, readonly RGB[]> = { smith: SPARKS, carrier: WATERY, gardener: LIVELY }

/* Small lights that fly off: at a change, at a blow on the anvil, from the buckets, from the fingers. */
export const BURST = {
  change: { n: 26, fast: [16, 40], up: [26, 62], life: 0.75, fall: 95 },
  strike: { n: 6, fast: [10, 34], up: [16, 40], life: 0.45, fall: 110 },
  pour: { n: 2, fast: [2, 9], up: [2, 8], life: 0.4, fall: 70 },
  plant: { n: 5, fast: [4, 12], up: [12, 26], life: 0.6, fall: 60 },
} as const
export type Burst = keyof typeof BURST

/* What a day of work is: how often it is that and not the fire or a talk; seconds a blow takes and how many make a round; seconds buckets are poured at a place and how far that wets; seconds for a plant, how long it grows, how many he sets at a time and how many one of them plants in a day. */
export const WORK = {
  often: 0.78, near: 170,
  /* Down the picture and a little aside: where one sees him at it. */
  before: 1.2,
  /* Never so near to the pilot that they hide each other, nor among those who sit by the fire. */
  room: 16, fire: 20,
  /* A house so far before a place hides it. */
  behind: [0, 14, 28], clear: 4,
  strike: { beat: 0.55, blows: 7, off: 8, falls: 0.6, ring: 10 },
  pour: { lasts: 1.7, r: 17, wets: 11, places: 3, step: 17 },
  plant: { lasts: 0.8, grows: 2.4, many: 5, most: 15, apart: 7, off: 5 },
} as const

/* What stands on a field turns to this under his water; everything dry elsewhere to grass. */
export const GREENS: Readonly<Record<number, readonly number[]>> = {
  [M.cropA]: [M.cropB, M.cropB, M.leafB], [M.cropC]: [M.garden, M.leafA], [M.cropD]: [M.cropB, M.leafA], [M.cropB]: [M.leafA, M.cropB], [M.furrow]: [M.garden, M.cropB, M.leafA], [M.mud]: [M.garden, M.leafB],
}
export const DRY: readonly number[] = [M.path, M.dry, M.sand, M.sandDark, M.mud, M.grassA, M.grassC, M.moss, M.snow, M.snowDark, M.rockA, M.rockB]
export const FRESH: readonly number[] = [M.meadow, M.grassB, M.leafA]

export const LEATHER: readonly RGB[] = [hex('#7a4a2c'), hex('#5a3320')]
export const STEEL: readonly RGB[] = [hex('#eef3f8'), hex('#a9b4c4'), hex('#5c6577')]
export const PAIL: readonly RGB[] = [hex('#a8794c'), hex('#74502f')]
export const WET_INK: readonly RGB[] = [hex('#a6e4ff'), hex('#4fa9dd')]
export const STRAWS: readonly RGB[] = [hex('#f0cf7a'), hex('#c49a4a')]
export const LEAF: readonly RGB[] = [hex('#7fce58'), hex('#3f8f45')]
export const HEART: RGB = hex('#fff0a8')
export const HAFT: RGB = hex('#6d4a33')
export const EMBERS: readonly RGB[] = [hex('#ff9a3c'), hex('#ffd76a')]
/* Beds bloom in the dye of the people and in two that go with every one. */
export const PETALS: readonly RGB[] = [hex('#fff4f0'), hex('#ffc93f')]

export const ANVIL = ['sSSSSSs', '.sSSSs.', '..ddd..', '.dwwwd.', '.wwwww.'] as const
export const PLANT = { stem: 7, more: 4 } as const
