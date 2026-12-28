import type { RGB } from '../../base/math'

/* Where the rock comes through: in the wall behind the room they live in, between the table and the garden. */
export const HOLE = { x: 146, y: 9, r: 9, teeth: 15, cracks: 7 } as const
/* Where the key stands, of the table top and then of the flame: at its lower left edge, clear of the round window and of her on the rail. */
export const KEYED = { x: HOLE.x - 25, y: HOLE.y + 10 } as const
/* From so far his flame or a plate reaches it, and how far to either side. */
export const REACHES = { far: 34, beside: 19 } as const

/* When it may come: in so many yards of a hundred, how likely on which visit, and how many seconds he has been in there by then; `stays`: never sooner after he came out of the lock. */
export const WHEN = { yards: 0.7, stays: 40, first: { odds: 0.3, least: 130, most: 210 }, second: { odds: 0.55, least: 42, most: 75 }, later: { odds: 1, least: 42, most: 70 } } as const
/* He has to be in that room, and not at its very ends. */
export const AMID = { x0: 30, x1: 168 } as const

/* The air: how long it lasts through an open hole, how much of the leak a plate leaves, how soon it is back. */
export const AIR = { lastsS: 58, plate: 0.34, backS: 5.5, eases: 5, least: 0.05 } as const
/* How long the flame takes to close it, bare and with a plate over it; `lost` is left of a seam he let go of. */
export const SEAM = { bareS: 3.6, plateS: 2.2 } as const
/* The plate: how long it flies from the table to the hole, and how it lies there; his own is up from so far below by so much of the seam. */
export const PLATE = { fliesS: 0.42, half: 13, high: 9.5, tilt: -0.13, up: 0.07, from: 28 } as const

/* The rock: how long the flash and the jolt are, how far it shakes, where the stone lies in the end, and how long ago it was for one who comes back to it. */
export const ROCK = { flashS: 0.34, jogS: 0.7, jog: 3.4, to: { x: 92, y: 42 }, flies: 0.13, cools: 9, longAgo: 600 } as const

/* How fast it draws one who stands, in cells a second (he walks 44), how far that is felt, and where right under it there is no more of it; what it does to one who is off his feet, less upward than he weighs. */
export const DRAWS = { feet: 30, far: 210, under: 10, along: 58, up: 17, most: 70, leans: 0.42, gust: { vx: 46, vy: -16 } } as const
/* And to what is light: how fast at most, and how hard. */
export const LIGHT = { pull: 210, most: 170, drift: 0.55, falls: 70, floor: 43 } as const

/* The iron lid of the round window: it comes round with the doors. */
export const LID = { r: 11, ribs: 5 } as const
/* The door to the well: how long it takes, how long it waits for those who run, how much air there has to be behind it, and from how far off it knows a suit. */
export const DOOR = { x0: 178, x1: 182, top: 20, foot: 44, shutS: 0.22, opensS: 0.7, waitS: 6, air: 0.85, knows: 9 } as const

/* The red lamps, how fast they turn, and how far their light goes over the wall. */
export const ALARM = { lamps: [{ x: 47, y: -40 }, { x: 116, y: -40 }], turnS: 2.1, wide: 62, down: 26, r: 46, from: 0.28, eases: 3 } as const
/* The lamps come on again one after the other, the nearest first: from which column to which each of them lights, and when. */
export const RELIT = { from: [117, 47, -20], soft: 16, first: 0.9, apart: 0.85, takes: 0.5 } as const

/* The rails one holds on to in there: two for his hook. */
export const RAILS = [{ x: 108, y: -32 }, { x: 172, y: -34 }, { x: 175, y: 6 }] as const

/* Those who live there: how much faster they run, where the last of them holds on, how high over her soles her hands are, how long she can, how near he has to be to help her, and how far she goes before all else for his hand. */
export const PLIGHT = { haste: 3.3, rail: { x: 174, y: 17 }, hands: 14, holdsS: 24, reach: 24, first: 200, lands: 0.6, slips: 0.35, thanksS: 3.6, seeksS: 16, by: 14, much: 1.86 } as const

export const RED: RGB = [255, 64, 44]
export const MIST: readonly RGB[] = [[232, 242, 255], [190, 214, 250], [150, 180, 236]]
export const VOID: RGB = [5, 6, 17]
export const SCORCH: RGB = [28, 24, 34]
export const HOT: RGB = [255, 168, 84]

/* What flies about: how many leaves, pages and socks; the blanket by its knots, how far those are apart, how wide it is, when the wind has it, how long it sticks in the hole, and how long it takes to slip through. */
export const FLUNG = { leaves: 22, pages: 4, socks: 2, knots: 8, apart: 3.1, wide: 5, blanketS: 0.9, sticksS: 3.2, outS: 1.6 } as const

/* The jet: how many streaks of air, how often a second each of them comes, for calm eyes too, and how long they are. */
export const JET = { many: 88, pace: 0.95, calm: 0.3, tail: 0.1 } as const
