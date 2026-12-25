/* The ground the town's plan may use, in ground units round the core. */
export const PLAN_X = 190
export const PLAN_Y = 96

export const WAY = { main: 0, street: 1, lane: 2, quay: 3, ring: 4, grand: 5 } as const
/* Half the ground each kind of way keeps free, and half of it that is drawn as road in the ages before wheels need more. A grand way is one of the great roads outside the wall: the verge it keeps from the first becomes a boulevard. */
export const WAY_HALF: readonly number[] = [2.1, 1.5, 1, 2.6, 4.6, 6.2]
export const ROAD_HALF: readonly number[] = [1.9, 1.5, 1, 1.8, 1.6, 1.7]

/* What holds a spot of the plan. */
export const HELD = { free: 0, way: 1, square: 2, wall: 3, shrine: 4, lot: 5, broad: 6, common: 7 } as const

/* Ground units between two points of a way. */
export const STEP = 2
/* The most lots a town can ever fill, and how far its streets go: the way walked from the market. */
export const LOTS_MOST = 500
export const WALK_MOST = 290
/* The market and the ground kept for the landmark beside it. */
export const SQUARE_R = 9.5
/* The town wall's reach from the market, and the band it keeps free: later the ring road runs there. */
export const WALL_REACH = 68
export const WALL_BAND = 4.6
/* Ground past the wall fills only after the ground inside it. */
export const PAST_WALL = 26
/* The great roads that are broad outside the wall, the ground kept for the great building of the last ages, and a park's. */
export const GRAND_WAYS = 3
export const CROWN_R = 15
export const PARK_R = 13

/* The quarters of a town (town/quarters.ts). */
export const QUARTER = { old: 0, blocks: 1, towers: 2, works: 3, harbour: 4, villas: 5 } as const

/* The ground one lot takes, by quarter: half its front and half its depth at least and at most, the gap to the next one, and how far it stands back from its street. */
export const LOT_SIZE: Readonly<Record<number, { hw: readonly [number, number]; hd: readonly [number, number]; gap: number; back: number }>> = {
  [QUARTER.old]: { hw: [2.3, 3.4], hd: [3, 4], gap: 0.1, back: 0 },
  [QUARTER.blocks]: { hw: [4.4, 6.6], hd: [4.6, 5.4], gap: 0, back: 0.2 },
  [QUARTER.towers]: { hw: [4.6, 6.4], hd: [4.6, 5.8], gap: 1.6, back: 0.4 },
  [QUARTER.works]: { hw: [5.6, 9], hd: [5.4, 7.4], gap: 2, back: 0.4 },
  [QUARTER.harbour]: { hw: [5, 8.4], hd: [4, 5], gap: 1.4, back: 0.4 },
  [QUARTER.villas]: { hw: [3.4, 4.4], hd: [3.6, 4.6], gap: 3.4, back: 2 },
}
