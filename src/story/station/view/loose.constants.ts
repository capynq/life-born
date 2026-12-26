/* How it goes: its own slow drift, how a body near by sets it moving, and how that dies down again. Speeds in cells a second. */
export const DRIFT = { own: 1.6, touch: 9, shove: 0.55, least: 7, most: 46, dies: 0.35, back: 0.5, spin: 0.09 } as const

/* A picture of each, and so many of it on the way round. */
export const SPRITE = { size: 44, turns: 24 } as const

/* The clock of a ship like hers, stopped: the long hand's rounds. */
export const STOPPED = 7.62
