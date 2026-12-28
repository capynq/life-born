import type { Box, Spot } from '../plans/plan'
import { BRIDGE_ROOM, INNER, LIVING, LOCK, MOUTH, WAYS, WELL } from '../plans/yardRooms.constants'

/* A yard whose people are gone, in the cells of the living one: smaller, for its slip is torn off. */
export const BOX = { left: -340, top: -480, w: 1560, h: 732 } as const
/* About where the slip ends, how ragged, and so long are the teeth of that. */
export const TORN = { x: 1130, ragged: 34, tooth: 13, hard: 1096 } as const

/* Over the well the shaft goes on up to where its lid was. */
export const HEAD = { x0: 190, y0: -322, x1: 226, y1: -100 } as const
export const LID = { x0: 190, y0: -348, x1: 226, y1: -322 } as const
/* Behind the bridge a small lock for freight, the door to it, and its hatch to the outside. */
export const HOLD = { x0: 422, y0: -2, x1: 456, y1: 44 } as const
export const GATE = { x0: 414, y0: 14, x1: 422, y1: 44 } as const
export const HATCH = { x0: 456, y0: 14, x1: 464, y1: 44 } as const
/* What is built about that lock, and the sill before its hatch. */
export const SHELL = { x0: 414, y0: -14, x1: 464, y1: 54 } as const
export const SILL = { x0: 464, y0: 44, x1: 490, y1: 50 } as const

/* The rooms one sees with the wall open, and the ways through, the first one leading outside. */
export const SEEN: readonly Box[] = [LOCK, LIVING, WELL, HEAD, BRIDGE_ROOM, HOLD]
export const DOORS: readonly Box[] = [MOUTH, INNER, ...WAYS, GATE, LID]

/* The mast broke off low; one can still climb what is left. */
export const MAST = { x0: 160, y0: -278, x1: 148, y1: -384 } as const

/* The crane stands where it stood, a rib on its cord. */
export const CRANE = { x: 596, reach: 168, rib: { y: -268, r: 74 } } as const
/* The conveyor on the bridge, and where its last plates lie. */
export const BELT = { x0: 396, x1: 516, y: -242, plates: [[418, 0], [452, 3], [497, 9]] } as const

/* So much of a ship they had done. */
export const LEFT = { ship: 9, least: 0.16, more: 0.14 } as const

/* The one lamp that still has something in it. */
export const LAMP: Spot = { x: 262, y: -42 }

/* How often a star without a people has one, once she has been given the other two. */
export const FOUNDED = { share: 0.45, salt: 1810 } as const

/* The good thing lies in the freight lock, on its shelf. */
export const FIND = { at: { x: 446, y: 34 }, is: ['heart', 'kit', 'rich'] } as const

export const VIEW = { eyes: { x: 420, y: -110 }, near: { x: 92, y: 4 }, lamp: { x: -80, y: -47 }, small: { x: -100, y: -58 }, wayOut: { x: -90, y: -12 }, aimed: { x: 640, y: 260 } } as const

export const ADRIFT = [
  { is: 'spanner', x: 74, y: -22, r: 7 }, { is: 'mug', x: 126, y: 4, r: 5 }, { is: 'jar', x: 100, y: -34, r: 5 }, { is: 'page', x: 150, y: -6, r: 5 }, { is: 'pot', x: 164, y: 12, r: 8 },
  { is: 'driver', x: 206, y: -40, r: 6 }, { is: 'spanner', x: 212, y: -160, r: 7 }, { is: 'water', x: 200, y: -92, r: 5 }, { is: 'tube', x: 207, y: -236, r: 7 },
  { is: 'driver', x: 300, y: -28, r: 6 }, { is: 'page', x: 352, y: 14, r: 5 }, { is: 'tube', x: 384, y: -30, r: 7 }, { is: 'jar', x: -40, y: 0, r: 5 },
] as const

/* How old it looks: how much of it is stained, and how much paler all of it. */
export const AGED = { stains: 0.72, deep: 0.62, grey: 0.34, lost: 0.9, tile: 19 } as const
