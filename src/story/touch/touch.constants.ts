import type { RGB } from '../base/math'

/* From this far of its middle, in its radii, a world is under her, and `first` before he ever stood on one: left alone she circles it at about 2.1. How near the rim of its disc a press may be. */
export const REACH = { ship: 2.5, first: 3, rim: 0.97, under: 0.9 } as const

export const RINGED = { rx: 16, ry: 10, thick: 2, ink: [255, 232, 170], a: 0.95 } as const satisfies { rx: number; ry: number; thick: number; ink: RGB; a: number }

/* The ring round a press that has not told yet what it is: its radius in cells, clear of the pointer and of the ring of a click; how strong all of it is, and the part that is full; `calm`: a still one, which does not fill. */
export const FILLS = { r: 11, dim: 0.22, full: 0.85, calm: 0.5, c: [130, 236, 232] as RGB } as const
