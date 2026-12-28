import type { RGB } from '../../base/math'

/* The ball: how large it is, how it falls in the rooms, how much of it is left after a wall and after a second of rolling or of floating; for calm eyes it soon rests. Once one is lost to the night, so long until there is another, let in at the top of the well. */
export const BALL = { r: 4, falls: 62, gives: 0.72, floor: 0.6, rolls: 0.45, floats: 0.93, rests: 0.35, still: 7, step: 2, most: 210, spins: 0.24, starts: { x: 208, y: 4 }, anew: { afterS: 40, y: -92, vy: 16 } } as const
/* From his hand: how fast it goes, how long it is in the air to where the pointer is, and how far before him he holds it. */
export const THROW = { pace: 150, least: 0.28, longest: 1.05, bare: 96, up: -0.42, hand: 7, high: 3, dots: 11, apart: 0.07, still: 9 } as const
/* The one in the well: how fast he dives, how near his hands have to come, how long he has it, how hard he throws, how much harder each time and at most, how long he waits for another, and how long he looks on while it flies at the hoop. */
export const GAME = { dives: 62, calm: 24, catches: 9, holdsS: 0.75, throws: 66, more: 0.13, most: 2.1, waitsS: 14, quiet: 0.45, ahead: 0.3, looksS: 2 } as const
/* The hoop on the wall of the well: its middle, half as wide as it is, and how long it is glad. */
export const HOOP = { x: 197, y: -70, wide: 9, gladS: 1.5, sparks: 26 } as const
/* What it does to what stands and hangs about: how fast it has to be, how long a lamp swings after it, and how a cup falls. */
export const KNOCKS = { least: 26, swingS: 4.2, near: 15, much: 7, cup: { wide: 7, high: 8, falls: 70, vy: -26 } } as const

export const LIGHT: RGB = [244, 246, 252]
export const RIM: readonly RGB[] = [[176, 66, 40], [244, 120, 62], [255, 186, 120]]
/* Round the dots that show where it would go, so that they are seen on a light wall too. */
export const SHADE: RGB = [20, 18, 38]
