import type { RGB } from '../../base/math'

/* How often a station that may have one has one, and the numbers its choices are made with. */
export const GUARDS = { share: 0.75, salt: 4100, round: 4110, lame: 4130, order: 4140, lasts: 4160 } as const

/* Its lamp: how far it falls, half as wide as it is, and how soft its edge is, which is next to nothing: what is lit is seen. */
export const EYE = { r: 88, half: 0.4, soft: 0.06, near: 1, least: 0.5, points: 2 } as const
/* Where on him it has to fall, from his middle, and where on legs that hang out. */
export const ON_HIM = [[-2, -6], [2, -6], [-2, 0], [2, 0], [-2, 6], [2, 6]] as const
export const ON_LEGS = [[3, 3], [5, 4], [7, 5]] as const

/* How sure it is of him, 0 to 1: so many seconds of light until it is all sure, so many until it has forgotten, and from where on it comes to look. */
export const SURE = { rises: 1.5, falls: 5, looks: 0.4, drops: 0.6 } as const

/* How it goes, in cells and seconds: on its round, to look, and after him. `starts`: how slowly it gets going. */
export const PACE = { round: 11, looks: 15, after: 25, bears: 36, starts: 3.2, near: 1.5 } as const
/* How fast its lamp turns, and how long its body waits before it follows; how far down it looks as it goes, and how far up a shaft. */
export const TURNS = { calm: 1.7, after: 2.5, body: 0.35, down: 0.34, up: 1.2 } as const
/* It listens so long, looks about at a place so long and so wide, and gives him up after so long without a sight of him. */
export const STOPS = { listens: 0.9, looks: 3, sweeps: 0.55, slow: 1.9, gives: 3, by: 15 } as const
/* So near its shoulder it gets hold of him; so long it takes, and so long it sets him out; whatever is in its way, it bears him no longer than `most`, so from the grip to the ground never 8. `shut`: how long the door stays shut. */
export const GRIP = { reach: 20, takes: 0.7, out: 1.7, most: 6.2, shut: 8, hangs: { x: 13, y: 0 }, slides: 0.5 } as const

/* How far each noise goes, in cells: it is heard there and nowhere else. `wall`: so much of that a wall between two rooms takes. A landing and a bump by how fast he was. */
export const NOISE = { step: 24, land: 30, bump: 44, flame: 62, perSpeed: 0.5, most: 64, from: 14, everyS: 0.7, wall: 14, runs: 95, stays: 0.5, stride: 0.5 } as const

/* So near its middle, and so low, he is up against it. */
export const TOUCH = { wide: 6, high: 30 } as const

/* How near he has to be to get behind a thing, how long until his legs drift out, and how far they are out when one sees them. `point`: so near it the pointer is on it; `cue`: from so far its key is shown, so high over the deck. `litS`: so long its light has to be on his legs before it gets hold of him there; `soonS`: when it could see him within so many seconds, to hide goes before what lies nearer. */
export const HIDE = { reach: 11, point: 7, cue: 30, high: 24, over: 26, driftsS: 6.5, shows: 0.4, draws: 4, lamp: 0.16, litS: 1, soonS: 2 } as const

/* In the light he brought back: so near he passes when it lifts its lantern to him, for so long, and so fast up and down; then not again until he has been farther off and some time is gone. */
export const GREETS = { near: 30, far: 40, s: 3.4, rises: 0.8, rests: 12 } as const

/* The light from porthole to porthole: how long it is in one, between two, at the last one, and gone before it begins anew. */
export const PASSES = { in: 2.4, between: 0.8, last: 4.2, out: 1.3, gone: 12, first: 2 } as const

export const INKS: Readonly<Record<'calm' | 'wary' | 'sure' | 'warm' | 'ring' | 'heard' | 'trail', RGB>> = {
  calm: [214, 232, 214], wary: [255, 190, 84], sure: [255, 74, 58], warm: [255, 224, 156], ring: [150, 214, 232], heard: [255, 206, 120], trail: [120, 150, 158],
}
