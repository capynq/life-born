import type { RGB } from '../../../base/math'

/* An old bottle: how large, how it falls, what a wall and the deck leave of its pace, and how slowly it may lie still; how it turns by how fast it goes, and in what steps it is reckoned. `takes`: so near it is in reach; `down`: so far at most it is put down. */
export const BOTTLE = { r: 2, falls: 62, gives: 0.24, rubs: 0.5, rolls: 0.1, still: 7, spins: 0.09, step: 1.5, most: 190, takes: 15, floats: 0.6, down: 40 } as const
/* From his hand: how fast, how long at least and at most until it is where he pointed, and where it goes without the pointer; how he holds it, and the dots that show its way. `tells`: so long after that its key still counts as the bottle's. */
export const THROWN = { pace: 130, least: 0.3, longest: 1.05, bare: 62, up: 0.1, hand: { x: 6, y: 1 }, dots: 9, apart: 0.075, tells: 0.4 } as const
/* The picture beside its key is that of what throws. */
export const THROWS = { chosen: 'glove' } as const
/* How far one hears it strike: by how fast it was, and from what pace on at all. `bare`: so much of that where there is no air, through the metal alone. */
export const CLINKS = { least: 46, perSpeed: 0.55, most: 84, from: 16, bare: 0.8 } as const
/* So often a bottle draws it off; then it picks it up. How near it goes, how long it bends, when it has it, and how long it looks at it. `looks`: so long it looks about before; `arm`: so far it reaches from the end of its way; `side`: it looks so far to one side of straight down. */
export const PICKS = { after: 3, by: 9, bends: 0.9, takes: 1.1, holds: 3.6, low: 9, side: 0.3, arm: 18, looks: 0.4 } as const

/* The breaker: how near he has to be, so near the pointer is on it, how high on the wall it hangs, and from how far its key is shown. */
export const BREAKER = { takes: 8, point: 6, high: 19, cue: 26, falls: 0.25, clicks: 26 } as const
/* With the light gone it stands still so long, feels its way along the wall, and needs so long at the lever. `lamp`: what is left of his own lamp; `room`: of the room. */
export const DARKNESS = { stops: 1.3, pace: 8, by: 9, pulls: 1.5, lamp: 0.4, room: 0.35, body: 0.6 } as const

/* The spark rod: how long it needs for the next one, how long the old one is out of itself, how long a bolt is seen, and its bends; `fizzS`: what is seen of one that is not full yet. */
export const SPARK = { fillsS: 20, boltS: 0.3, calmS: 0.8, bends: 7, wide: 5, sparksS: 1.6, long: 11, from: 8, fizzS: 0.35 } as const
/* How long it lies after a spark and after his line, how soon it is down, how long it takes to get up, and for so long after that no hook finds it again. */
export const DOWN = { shock: 4.4, trip: 3.6, falls: 0.32, rises: 1, steady: 12, slides: 52, rubs: 2.4 } as const
/* How it lies, on its face and on its back: so far turned about a place so high over its soles, and so much lower. */
export const LIES = { pivot: -14, face: { turn: 1.25, drops: 5 }, back: { turn: 1.42, drops: 7 } } as const

export const GLASS: Readonly<Record<'rim' | 'own' | 'deep' | 'glint' | 'cork', RGB>> = {
  rim: [150, 222, 176], own: [74, 148, 112], deep: [36, 82, 70], glint: [240, 255, 244], cork: [206, 150, 96],
}
/* The two little lamps on the breaker. */
export const LAMPS: Readonly<Record<'on' | 'off', RGB>> = { on: [120, 226, 150], off: [255, 92, 64] }
