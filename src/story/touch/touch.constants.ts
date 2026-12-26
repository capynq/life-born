import type { RGB } from '../base/math'

/* From this far of its middle, in its radii, a world is under her, and how near the rim of its disc a press may be. */
export const REACH = { ship: 1.5, rim: 0.97 } as const

/* The ring round a press that has not told yet what it is: its radius in cells, clear of the pointer and of the ring of a click; how strong all of it is, and the part that is full; `calm`: a still one, which does not fill. */
export const FILLS = { r: 11, dim: 0.22, full: 0.85, calm: 0.5, c: [130, 236, 232] as RGB } as const
