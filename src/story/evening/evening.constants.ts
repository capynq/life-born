import type { RGB } from '../base/math'

/* How long the parts of a day are, in seconds; the first day from one to the other by the world. After each night comes a long day. */
export const HOURS = { day: [150, 210], dusk: 36, night: 110, dawn: 34, long: 300 } as const

/* From one long day to the next. */
export const RING = HOURS.long + HOURS.dusk + HOURS.night + HOURS.dawn

/* The light of the hours, a share of each colour: a low sun, the night, and the first of the morning. It is never pitch black. */
export const DAY: RGB = [1, 1, 1]
export const LOW_SUN: RGB = [1, 0.79, 0.62]
export const NIGHT: RGB = [0.3, 0.37, 0.54]
export const ROSE: RGB = [0.92, 0.78, 0.78]

/* What a lamp leaves of the colours in the midst of its light. */
export const LAMPLIT: RGB = [1, 0.93, 0.78]

/* In how many steps a light fades out into the dark, and how flat it lies on the ground. The colours of the hour go on in so many steps from black to white. Of more lamps than `most` the last are left out. */
export const FADES = { steps: 16, flat: 0.7, table: 128, power: 1.3, least: 0.02, tints: 128, most: 60 } as const

/* How far the lights reach, in cells, and how much of the night each takes. */
export const LAMPS = {
  his: { r: 50, much: 0.8, up: 6 },
  mask: { r: 120, much: 0.7, up: 6 },
  ship: { r: 74, much: 0.85, up: 8 },
  hearth: { r: 88, much: 1, up: 3 },
  door: { r: 20, much: 0.6, up: 4 },
  torch: { r: 84, much: 1, up: 9 },
  house: { r: 92, much: 1, up: 12 },
  brand: { r: 56, much: 0.95, up: 12 },
} as const

/* How long the first day lasts yet where `&dusk` asks for the evening, and how fast it is morning once he sleeps. */
export const SOON = 6
