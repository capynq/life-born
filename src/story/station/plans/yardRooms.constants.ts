import type { Box, Room } from './plan'

/* The rooms of the yard one can go into, as one sees them with the wall open: the mouth, the lock, the room they live in, the well in the middle that weighs nothing, and the bridge. */
export const MOUTH = { x0: -78, y0: -37, x1: -56, y1: -11 } as const
export const LOCK = { x0: -56, y0: -30, x1: -4, y1: 30 } as const
export const INNER = { x0: -4, y0: -13, x1: 4, y1: 9 } as const
export const LIVING = { x0: 4, y0: -46, x1: 178, y1: 44 } as const
export const WELL = { x0: 182, y0: -100, x1: 234, y1: 44 } as const
export const BRIDGE_ROOM = { x0: 240, y0: -46, x1: 414, y1: 44 } as const
export const SEEN = [LOCK, LIVING, WELL, BRIDGE_ROOM] as const
/* The ways between them; only the bad night shuts the first (`breach/`). */
export const WAYS = [{ x0: 178, y0: 20, x1: 182, y1: 44 }, { x0: 234, y0: 20, x1: 240, y1: 44 }] as const

/* Down from the mouth into the lock, and from the landing into the room: where each step begins and how deep it lies; the last one goes on to the wall. */
export const LOCK_STEPS = [[-56, -11], [-48, -6], [-42, -1], [-36, 4], [-30, 9]] as const
export const STAIRS = [[4, 9], [22, 14], [27, 19], [32, 24], [37, 29], [42, 34], [47, 39], [52, 44]] as const

const down = (steps: readonly (readonly [number, number])[], { y0, x1 }: Box): Room[] => steps.map(([x, y], n) => ({ x0: x, y0, x1: steps[n + 1]?.[0] ?? x1, y1: y }))

/* Where there is room for one: over each step as far down as that lies. */
export const HOLLOWS: readonly Room[] = [...down(LOCK_STEPS, LOCK), ...down(STAIRS, LIVING), WELL, BRIDGE_ROOM]

export const FLOOR = 44
/* The great round window of the bridge, and the small one over the table. */
export const PANE = { x: 326, y: -4, r: 35 } as const
export const PORTHOLE = { x: 129, y: -15, r: 12 } as const
