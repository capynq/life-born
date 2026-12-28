import type { Spot } from '../plans/plan'
import type { Lone } from '../plans/plans'

/* The low places by the walls of a room, where a box, a drive, a crack or a lock can be: `x`, and how far over the floor each of them has its middle. */
export const LOW = { lamp: 21, air: 18, weight: 9, lock: 12 } as const

/* A door that may be stuck: its number, where the cell goes on this side of it, and the rooms one can be in before it. Once open it never shuts, so nobody is ever behind it. */
export interface Stuck { door: number; near: Spot; before: readonly number[] }

/* Where a cable may hang: beside a door, `x` its middle. */
export interface Hangs { door: number; x: number }

export interface Part {
  room: number
  lamps: readonly Spot[]
  low: readonly number[]
  cables: readonly Hangs[]
  /* How strong its lamps are, where the room is so small that they stand close to its walls. */
  dims?: number
}

/* Where things can be wrong in each, and where cells lie: -1 is outside. */
export interface Places { stuck: readonly Stuck[]; parts: readonly Part[]; cells: readonly { room: number; at: Spot }[] }

export const PLACES: Record<Lone, Places> = {
  watch: {
    stuck: [
      { door: 1, near: { x: -13, y: 17 }, before: [-1, 0] },
      { door: 2, near: { x: 106, y: 30 }, before: [-1, 0, 1] },
    ],
    parts: [
      { room: 1, lamps: [{ x: 33, y: -36 }, { x: 77, y: -36 }, { x: 72, y: 7 }], low: [32, 101], cables: [{ door: 1, x: 16 }, { door: 2, x: 104 }] },
      { room: 2, lamps: [{ x: 146, y: -44 }, { x: 212, y: -44 }, { x: 229, y: 6 }], low: [173, 221], cables: [{ door: 2, x: 134 }] },
    ],
    cells: [
      { room: -1, at: { x: -122, y: -16 } }, { room: -1, at: { x: 62, y: -62 } }, { room: 0, at: { x: -46, y: -22 } }, { room: 0, at: { x: -34, y: 26 } },
      { room: 1, at: { x: 68, y: 39 } }, { room: 1, at: { x: 80, y: 50 } }, { room: 2, at: { x: 134, y: 38 } }, { room: 2, at: { x: 158, y: 50 } },
    ],
  },
  relay: {
    stuck: [],
    parts: [{ room: 0, lamps: [{ x: 31, y: -25 }, { x: 61, y: -25 }], low: [29, 60], cables: [{ door: 0, x: 29 }], dims: 0.6 }],
    cells: [{ room: 0, at: { x: 72, y: -22 } }, { room: 0, at: { x: 20, y: -23 } }],
  },
}
