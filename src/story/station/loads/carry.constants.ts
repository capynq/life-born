/* What one can take from there: her chart, a canister of fuel, a plate of iron, and the small one once its lamp is out. From a great rock it is ore, small, or a whole lump of one of four forms. */
export type Lump = `lump${0 | 1 | 2 | 3}`
export type Load = 'chart' | 'fuel' | 'iron' | 'small' | 'ore' | Lump

/* Where they are until then. The small one lies where it brought him. */
export const LOADS: Record<Exclude<Load, 'small' | 'ore' | Lump>, { x: number; y: number; r: number }> = {
  chart: { x: 201, y: 30, r: 12 },
  fuel: { x: -16, y: 2, r: 6 },
  iron: { x: 104, y: 16, r: 7 },
}

/* How far his arm goes, how long the cord is between him and what he takes along, how far behind one thing the next hangs, and how wide they are to a wall. */
export const ARM = { reach: 24, cord: 15, next: 13, ship: 30, wide: 6 } as const

/* What the ship has of it. */
export const GIVES = { fuel: 0.3, shape: 3 } as const

/* From his hand into her, in seconds. */
export const SET_S = 0.7
