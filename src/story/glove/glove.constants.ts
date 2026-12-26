import type { RGB } from '../base/math'

/* Its row in the table of pieces, its number on a ground, and the place it goes to: his hand has the torch for good. */
export const GLOVE = 'glove'
export const GLOVE_ID = 902
export const GLOVE_PLACE = 'belt1'

/* `least`: a tap throws so much of a full wave. `rest`: seconds until the next. `asks`: seconds between two looks at what the pointer is on. */
export const PALM = { least: 0.6, rest: 0.12, asks: 0.07 } as const

/* The step back a full wave gives him in cells a second, how long he is seen leaning into it, and the jolt of the picture. */
export const KICK = { back: 290, poses: 0.3, jolt: 0.45, calms: 4 } as const

/* The wave: cells a second, how far it goes on behind what it struck, half its width and how much a full one adds, how far its ends hang back, and what loose things beside its way it takes along. */
export const WAVE = { pace: 520, past: 70, half: 25, more: 17, hangs: 0.6, thick: 18, beside: 11, dust: 10, bends: 8 } as const

/* His hand: cells over his boots, and how far it is stretched out while the light gathers. */
export const HAND = { up: 11, breast: 13, out: 9 } as const

export const LIGHT: RGB = [150, 236, 246]
export const WHITE: RGB = [240, 253, 255]
export const COPPER: Readonly<Record<string, RGB>> = { a: [232, 142, 82], b: [176, 92, 58], c: [255, 206, 150], l: [150, 236, 246] }
export const DARK: RGB = [22, 16, 28]

/* Where it lies: beyond the last house, on the side where she sets down, looked for so far about. */
export const LIES = { beyond: 9, step: 5, seek: 130 } as const
