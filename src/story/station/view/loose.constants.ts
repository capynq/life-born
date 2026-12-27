/* How it goes: its own slow drift, how a body near by sets it moving, and how that dies down again. Speeds in cells a second. */
export const DRIFT = { own: 1.6, touch: 9, shove: 0.55, least: 7, most: 46, dies: 0.35, back: 0.5, spin: 0.09 } as const

/* Where a thing weighs a little it hangs as it was left until he comes so near; then it sinks, never faster than that, and lies: how soon it lies still, and upright. `lies`: so little above what is under it. */
export const SINKS = { pull: 5, most: 9, wakes: 84, still: 5, lies: 1.5 } as const

/* Where the weight comes and goes: how fast a thing leaps up and how wildly it turns as that goes, how it falls when it comes, and how much of that throws it up again from the floor, if it came down faster than `thuds`. */
export const TOSSED = { up: 13, upMore: 15, spin: 1.5, pull: 62, most: 84, back: 0.3, thuds: 16 } as const

/* A picture of each, and so many of it on the way round. */
export const SPRITE = { size: 44, turns: 24 } as const

/* The clock of a ship like hers, stopped: the long hand's rounds. */
export const STOPPED = 7.62
