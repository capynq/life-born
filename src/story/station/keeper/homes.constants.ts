import type { Box, Spot } from '../plans/plan'

/* The six things it does. */
export const CHORES = ['pours', 'straps', 'wipes', 'winds', 'rights', 'knocks'] as const
export type Chore = (typeof CHORES)[number]

/* What one can get behind: where he stands then, and on which side his legs would drift out. */
export interface Hide { is: 'pipes' | 'locker'; x: number; out: 1 | -1 }

/* Where a chore is done: the thing, and where it stands before it. */
export interface Slot { x: number; stands: number }

/* The room of a station it keeps, and all it needs to know of it. */
export interface Home {
  room: number
  /* The deck, and how far along it it goes. */
  floor: number
  track: readonly [number, number]
  slots: readonly Slot[]
  hides: readonly Hide[]
  /* The way it sets him out, from its hand. */
  out: readonly Spot[]
  /* Where the breaker hangs on its wall, and where a bottle lies as he comes in. */
  breaker: number
  bottle: Spot
  /* What shuts for a while behind him. */
  door: Box
  /* The portholes its light goes by, the nearest to a ship at the clamp last. */
  panes: readonly { x: number; y: number; r: number }[]
}

export const HOMES: Readonly<Record<'watch' | 'relay', Home>> = {
  relay: {
    room: 0, floor: 26, track: [30, 64],
    slots: [{ x: 41, stands: 33 }, { x: 51, stands: 59 }, { x: 69, stands: 61 }],
    hides: [{ is: 'pipes', x: 22, out: 1 }, { is: 'pipes', x: 75, out: -1 }],
    out: [{ x: 14, y: -2 }, { x: -26, y: 2 }],
    breaker: 60, bottle: { x: 3, y: 0 },
    door: { x0: -12, x1: -8, y0: -24, y1: 2 },
    panes: [{ x: 72, y: 9, r: 4 }, { x: 54, y: -8, r: 10 }, { x: 27, y: -20, r: 4 }],
  },
  watch: {
    room: 1, floor: 54, track: [22, 100],
    slots: [{ x: 24, stands: 33 }, { x: 45, stands: 37 }, { x: 72, stands: 64 }, { x: 92, stands: 100 }],
    hides: [{ is: 'pipes', x: 11, out: 1 }, { is: 'locker', x: 57, out: 1 }, { is: 'pipes', x: 109, out: -1 }],
    out: [{ x: 9, y: 12 }, { x: -12, y: 12 }, { x: -66, y: -13 }, { x: -90, y: -12 }],
    breaker: 35, bottle: { x: -9, y: 27.9 },
    door: { x0: -78, x1: -74, y0: -37, y1: -11 },
    panes: [{ x: 204, y: -12, r: 8 }, { x: 150, y: -12, r: 8 }, { x: 34, y: -12, r: 8 }, { x: -28, y: 4, r: 6 }],
  },
}

/* How long each is done, in seconds. */
export const LASTS: Readonly<Record<Chore, number>> = { pours: 4.6, straps: 4.2, wipes: 4.4, winds: 4, rights: 3.6, knocks: 5.4 }
