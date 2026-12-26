import { PACE } from '../pilot/pilot.constants'

/* The ground is looked at in squares so wide and, as rows lie foreshortened, so deep. */
export const SQUARE = { col: 4, row: 3 } as const

/* The eight neighbours of a square; the opposite of the k-th is the (k + 4)th. */
export const AROUND = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]] as const

/* How much longer a stretch takes ankle deep and knee deep in water, and what it counts for more beside an edge: he keeps a little off it. */
export const SLOW: readonly number[] = [1, PACE.land / PACE.shallow, PACE.land / PACE.knee, Infinity]
export const BESIDE = 1.25

/* So many squares are looked at in one frame: when a ground is new (`first`: in the very first frame, then twice as many in each), and on each search, or on one that leads nobody (`scout`). */
export const WORK = { ground: 2000, first: 200, search: 2500, scout: 1000 } as const

/* How near a corner he turns to the next, how wide of an edge he cuts, and how much dearer than the way found a straight line may be. */
export const TURN = { near: 4, wide: 2, dearer: 1.02, more: 2 } as const

/* Seconds without coming nearer before he thinks again, how often he does, and how soon one who is led thinks anew. */
export const AGAIN = { after: 0.4, tries: 3, led: 0.2 } as const

/* A place in a rock or a wall means the ground beside it, this far off or on his side of it. A place he gets no nearer to than `far` is out of reach. */
export const ASIDE = { near: 12, step: 1.5, far: 14 } as const

/* Of two shores as near to the place he takes the one on his side. */
export const OWN_SIDE = 0.15
