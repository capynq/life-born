import type { RGB } from '../base/math'

/* Metal in the sun: seconds from one gleam to the next and how long one lasts, how far its rays go on a disc and on a light far off, and how bright it is; for calm eyes it only swells a little. */
export const GLEAM = { every: 8, lasts: 1.7, rays: 6, far: 4, glow: 8, calm: 0.45 } as const
export const STEEL: RGB = [255, 250, 236]
export const WARM: RGB = [255, 214, 156]

/* From this radius of the disc on the very place gleams, and it is known where the old ship lies; so near the rim, and with the sun so high, it is still seen. */
export const PLACED = { from: 7, rim: 0.94, sun: 0.1 } as const

/* A place for her is good when it lies in the light now and so many of the world's own seconds later. */
export const LATER = 45

/* The small picture of her world in the empty place of the lens. */
export const TINY = 5
/* Its night is lifted by this power, as it is only ten cells wide, and the ship gleams on it so much more often. */
export const TINY_LIFT = 0.5
export const TINY_OFTEN = 2
