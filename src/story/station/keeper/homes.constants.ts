import type { Box, Kind, Spot } from '../plans/plan'
import { WAYS } from '../plans/yardRooms.constants'
import { GATE, LID } from '../husk/husk.constants'

/* The six things it does in a small house; where there is a shaft it also shines up that. */
export const CHORES = ['pours', 'straps', 'wipes', 'winds', 'rights', 'knocks'] as const
export type Chore = (typeof CHORES)[number] | 'shines'

/* What one can get behind: where he stands then, and on which side his legs would drift out. */
export interface Hide { is: 'pipes' | 'locker'; x: number; out: 1 | -1 }

/* Where a chore is done: the thing, and where it stands before it; where a house has many, what can be done there and in which room that is. `own`: what it is done at is there anyway. */
export interface Slot { x: number; stands: number; is?: readonly Chore[]; room?: number; own?: true }

/* A way it sets him out: from where along its track, from its hand by which places, where he stands then if not at the clamp, and what shuts behind him. `lid`: one goes in by it from above. */
export interface Out { at: number; way: readonly Spot[]; to?: Spot; door: Box; lid?: true }

/* The rooms of a station it keeps, and all it needs to know of them. */
export interface Home {
  /* From left to right, and the doorways from one to the next. */
  rooms: readonly number[]
  through: readonly Box[]
  /* The deck, and how far along it it goes. */
  floor: number
  track: readonly [number, number]
  /* It holds on to this where nothing weighs. */
  rail: readonly [number, number]
  /* So much faster it goes on its round, for a long one. */
  strides: number
  slots: readonly Slot[]
  /* So many of them are its round, not always in their order; else all of them are. */
  most?: number
  hides: readonly Hide[]
  outs: readonly Out[]
  /* Where the breaker hangs on its wall, and where a bottle lies as he comes in. */
  breaker: number
  bottle: Spot
  /* The portholes its light goes by, the nearest to a ship at the clamp last. */
  panes: readonly { x: number; y: number; r: number }[]
}

export const HOMES: Readonly<Record<Exclude<Kind, 'yard'>, Home>> = {
  relay: {
    rooms: [0], through: [], floor: 26, track: [30, 64], rail: [22, 72], strides: 1,
    slots: [{ x: 41, stands: 33 }, { x: 51, stands: 59 }, { x: 69, stands: 61 }],
    hides: [{ is: 'pipes', x: 22, out: 1 }, { is: 'pipes', x: 75, out: -1 }],
    outs: [{ at: 30, way: [{ x: 14, y: -2 }, { x: -26, y: 2 }], door: { x0: -12, x1: -8, y0: -24, y1: 2 } }],
    breaker: 60, bottle: { x: 3, y: 0 },
    panes: [{ x: 72, y: 9, r: 4 }, { x: 54, y: -8, r: 10 }, { x: 27, y: -20, r: 4 }],
  },
  watch: {
    rooms: [1], through: [], floor: 54, track: [22, 100], rail: [14, 108], strides: 1,
    slots: [{ x: 24, stands: 33 }, { x: 45, stands: 37 }, { x: 72, stands: 64 }, { x: 92, stands: 100 }],
    hides: [{ is: 'pipes', x: 11, out: 1 }, { is: 'locker', x: 57, out: 1 }, { is: 'pipes', x: 109, out: -1 }],
    outs: [{ at: 22, way: [{ x: 9, y: 12 }, { x: -12, y: 12 }, { x: -66, y: -13 }, { x: -90, y: -12 }], door: { x0: -78, x1: -74, y0: -37, y1: -11 } }],
    breaker: 35, bottle: { x: -9, y: 27.9 },
    panes: [{ x: 204, y: -12, r: 8 }, { x: 150, y: -12, r: 8 }, { x: 34, y: -12, r: 8 }, { x: -28, y: 4, r: 6 }],
  },
  /* A dead yard: where they lived, the well, the bridge, and the lock for freight behind it. */
  husk: {
    rooms: [12, 13, 14, 16], through: [...WAYS, GATE], floor: 44, track: [66, 446], rail: [184, 232], strides: 1.5, most: 6,
    slots: [
      { x: 76, stands: 66, is: ['straps'], room: 0, own: true }, { x: 129, stands: 121, is: ['pours'], room: 0, own: true }, { x: 164, stands: 156, is: ['wipes', 'rights'], room: 0, own: true },
      { x: 214, stands: 206, is: ['knocks', 'knocks', 'shines'], room: 1 },
      { x: 288, stands: 280, is: ['winds', 'wipes'], room: 2 }, { x: 327, stands: 319, is: ['straps', 'wipes'], room: 2 }, { x: 384, stands: 392, is: ['rights', 'winds'], room: 2 },
      { x: 444, stands: 436, is: ['wipes', 'shines'], room: 3, own: true },
    ],
    hides: [{ is: 'pipes', x: 59, out: 1 }, { is: 'pipes', x: 148, out: -1 }, { is: 'pipes', x: 190, out: 1 }, { is: 'locker', x: 254, out: 1 }, { is: 'locker', x: 354, out: -1 }, { is: 'pipes', x: 428, out: 1 }],
    outs: [
      { at: 66, way: [{ x: 44, y: 24 }, { x: 8, y: 8 }, { x: -30, y: 6 }, { x: -66, y: -13 }, { x: -90, y: -12 }], door: { x0: -78, x1: -74, y0: -37, y1: -11 } },
      { at: 208, way: [{ x: 208, y: -60 }, { x: 208, y: -210 }, { x: 206, y: -352 }, { x: 180, y: -347 }], to: { x: 180, y: -347 }, door: { ...LID, y1: LID.y0 + 10 }, lid: true },
    ],
    breaker: 270, bottle: { x: -9, y: 27.9 },
    panes: [{ x: 326, y: -4, r: 35 }, { x: 129, y: -15, r: 12 }],
  },
}

/* How long each is done, in seconds. */
export const LASTS: Readonly<Record<Chore, number>> = { pours: 4.6, straps: 4.2, wipes: 4.4, winds: 4, rights: 3.6, knocks: 5.4, shines: 4.8 }
