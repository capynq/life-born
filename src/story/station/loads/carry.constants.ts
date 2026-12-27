/* What one can take from there: her chart, a canister of fuel, a plate of iron, the small one once its lamp is out; and the tip of a relay's rod, which belongs there and not into her. From a great rock it is ore, small, or a whole lump of one of four forms. A cell goes into what starves for it, and what a dead station gives back when it lives is a warm heart, a box of all that mends her, or a stone full of crystals. */
export type Lump = `lump${0 | 1 | 2 | 3}`
export type Prize = 'heart' | 'kit' | 'rich'
export type Load = 'chart' | 'fuel' | 'iron' | 'small' | 'tip' | 'ore' | 'cell' | Prize | Lump

/* These belong to the station, and not into her. */
export const STAYS: ReadonlySet<Load> = new Set<Load>(['tip', 'cell'])

/* How far his arm goes, how long the cord is between him and what he takes along, how far behind one thing the next hangs, how wide they are to a wall, and how far to the side and how high a thing still counts as over him. */
export const ARM = { reach: 24, cord: 15, next: 13, ship: 30, wide: 6, beside: 14, over: 60 } as const

/* What the ship has of it. */
export const GIVES = { fuel: 0.3, shape: 3, rich: 3 } as const

/* From his hand into her, in seconds. */
export const SET_S = 0.7
