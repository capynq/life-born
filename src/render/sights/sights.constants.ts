import { C } from '../palette'

/* The rare sights of space (LB-143, step 10): one kind over one world, on the orbit warships would fly, which never do where a sight is. */

export const SIGHT = { odd: 0, fleet: 1, derelict: 2 } as const

/* The fewest and the most ships of a fleet: how many is dealt with each golden age, and stays while it lasts. */
export const FLEET_SHIPS: readonly [number, number] = [3, 5]

/* A cold hull is there from the year ruins are gone, until this many years after its people's end; one star people in DERELICT_ONE_IN left one. */
export const DERELICT_YEARS = 5e8
export const DERELICT_ONE_IN = 3
export const DERELICT_SALT = 0x0de1

/* Each kind's orbit in world radii, seen from as little above as the warships', its lean and the seconds of a round. */
export const COURSES: readonly { reach: number; roll: number; period: number }[] = [
  { reach: 1.95, roll: 0.26, period: 210 },
  { reach: 1.95, roll: -0.22, period: 190 },
  { reach: 2.15, roll: 0.36, period: -420 },
]
export const FLAT = 0.3

/* The most of its world's radius a ship of each kind is long, and its length in shares of a colony ship's, a liner's and a liner's. */
export const WORLD_SHARES: readonly number[] = [0.62, 0.27, 0.44]
export const LENGTHS: readonly number[] = [0.95, 0.72, 0.9]

/* A fleet flies in a wedge: how far each rank is behind the one before and out from the middle, in its ships' lengths. */
export const RANK_BACK = 1.15
export const RANK_OUT = 0.62
export const FLEET_BURN = 0.35
/* The discs its way round its world is laid out in for the names beside it. */
export const TRACK_STEPS = 48

/* A cold hull turns over once in this many seconds; one pixel in RUST_ONE_IN of it is rust, and one in GONE_ONE_IN a hole. */
export const TUMBLE_PERIOD = 170
export const RUST_ONE_IN = 5
export const GONE_ONE_IN = 23
export const RUST_FROM_PX = 9
/* Its tones from the lightest a hull has to the darkest. */
export const COLD: readonly number[] = [C.haze, C.steel, C.slate, C.navy]
export const COLD_FROM: readonly number[] = [0.7, 0.4, 0.15]
export const RUSTS: readonly number[] = [C.rust, C.maroon]

/* The years after which the scene looks again for cold hulls though nothing in the tables changed. */
export const DERELICT_STEP = 1e6
export const LEAST_PX = 1.5
/* Below this length an odd hull is a dart of its people's common craft, for its shape would not show. */
export const SHAPED_FROM_PX = 7
export const SUNS = 8
export const PICTURES_KEPT = 120
export const LAMP_PERIOD = 7
export const LAMP_GLOW = 0.3
