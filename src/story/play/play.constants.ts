/* A cell of the picture is so many pixels that the picture is about this many cells high. */
export const CELLS_HIGH = 500

/* A frame is taken as at most this long, and stepped in parts no longer than the second. */
export const STEP = { most: 0.05, part: 0.009 }

/* How many frames the loop keeps the cost of, for the tools. */
export const COSTS_KEPT = 4096

/* The still sky of a flight: how far past the picture it reaches, how it slides against her way, and how bright it is. */
export const SKY = { rim: 48, slide: 0.011, bright: 0.6, box: 5200 }

/* How soon her sill sinks when the pilot steps out of her, and comes up again. */
export const SILL_EAGER = 4.5

/* A world is painted anew when its warmth has moved so many degrees. After news of her star it is read again so many seconds later, when the frame that shows it is there. */
export const WATCH = { warm: 8, readS: 0.4 }

/* How often the worlds are put in the order she may need them, and how far ahead of her that looks. */
export const ORDER = { everyS: 0.7, aheadS: 2.5 }

/* Columns of the sim's tables of peoples (`features/civs/frame.ts`), each a star and a slot: a people's birth world and its seat in the rows, a colony in the lights. */
export const PEOPLE_AT = [{ host: 2, slot: 3 }, { host: 19, slot: 20 }] as const
export const BORN_AT = 8
export const COLONY_AT = { host: 1, slot: 11 } as const

/* How long one picture goes over into the next where nothing may move. */
export const CUT_S = 0.25
