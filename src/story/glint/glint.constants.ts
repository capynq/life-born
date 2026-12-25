import type { RGB } from '../base/math'

/* Metal in the sun: seconds from one gleam to the next and how long one lasts, how far its rays go on a disc and on a light far off, and how bright it is; for calm eyes it only swells a little. */
export const GLEAM = { every: 8, lasts: 1.7, rays: 6, far: 4, glow: 8, calm: 0.45 } as const
export const STEEL: RGB = [255, 250, 236]
export const WARM: RGB = [255, 214, 156]

/* From this radius of the disc on the very place gleams, and it is known where the old ship lies; so near the rim, and with the sun so high, it is still seen. */
export const PLACED = { from: 7, rim: 0.94, sun: 0.1 } as const

/* A place for her is good when it lies in the light now and so many of the world's own seconds later. */
export const LATER = 45

/* The light in the cleft: how long a beat lasts and when the strong one follows the weak, in seconds; how far it shines on a disc and on a light far off; the way of the crack, column by column, and how many of the disc's radii go on one cell of its half; how dark its walls are. */
export const RIFT = { beat: 0.8, next: 0.62, glow: 9, far: 7, way: [1, 0, 0, -1, 0, 1, 0, 0, -1], share: 3, walls: 0.6 } as const
export const DEPTH: RGB = [44, 22, 84]
export const VIOLET: RGB = [196, 160, 255]
export const PALE: RGB = [244, 232, 255]

/* The small picture of a world in the empty place of what lies there. */
export const TINY = 5
