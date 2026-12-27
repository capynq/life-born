import type { RGB } from '../base/math'

/* A house burns for so many seconds; put out before `saved` of them it still stands. Every `beat` seconds it heats what is near, `reach` cells about, and how strongly; the chain of blows makes it weaker from house to house and ends it. A house that is not heated cools, so much a second. */
export const BURNS = { s: 38, saved: 15, beat: 2.4, reach: 38, heat: 0.4, cools: 0.05, grows: 3 } as const

/* Never more of a village than this share, and always one house left. */
export const LOSES = { share: 0.5, least: 2 } as const

/* Its flames: half a tongue's width, how high, how far apart along a house, and its light on the ground. */
export const BLAZE = { half: 5, high: 23, apart: 5, glow: 62, strong: 0.5, sparks: 5, steam: 26 } as const

export const SMOULDER = { high: 90, from: 5, to: 15, after: 60 } as const

/* So many years after it was lost folk have built a house up again. */
export const REBUILT = 60

/* They carry water to it themselves if it is not too far: so many of them, and what one jar does of what puts it out. */
export const BUCKET = { most: 4, far: 230, near: 7, throws: 9, bends: 0.55, strength: 0.17, ink: [150, 206, 236] as RGB } as const

/* A thrown ball of water: how far from the house he stands, how near the pointer has to be to it, and how long it flies. */
export const DOUSE = { near: 56, stand: 44, round: 14, s: 0.85 } as const

/* As it is put out: so many puffs of steam and drops of water. */
export const HISS = { steam: 38, drops: 34 } as const

export const DARK_SMOKE: RGB = [70, 58, 70]

/* A shower over a village that burns, where a world has water in its air: at one in so many fires; so many seconds after it began; how long it lasts and how soon it is there and gone; how often it wets what burns and how much of what puts it out that is; and how far about the village it falls. */
export const RAIN = { one: 2, after: 21, s: 17, comes: 3.5, beat: 0.8, strength: 0.14, round: 60 } as const

/* As it is seen: so many drops, how long and how slanted each is, how fast they fall, how strong, and how much darker the land is under it. */
export const DROPS = { most: 260, long: 9, slant: 0.28, pace: 520, a: 0.34, splash: 90, dims: 0.2, ink: [176, 206, 232] as RGB, dusk: [30, 40, 66] as RGB } as const
/* A spark on a roof: how strong it must be, how many roofs are dry enough, and what it warms the others. */
export const THATCH = { least: 0.5, dry: 0.45, warms: 0.55 } as const
