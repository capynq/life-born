import { hex, type RGB } from '../../base/math'

/* How many live to a house, and at the most in one village; how many of them are children. */
export const COUNT = { hut: 2.3, most: 24, child: 0.3 } as const

/* Cells a second: at a walk, under a load, a child at play, one who makes room for her; how soon they come to it, and the length of a stride. */
export const PACE = { walk: 21, laden: 16, run: 36, haste: 42, ease: 7, stride: 13, childStride: 9 } as const

/* They walk this far round her, and nobody stays nearer than that under her engines. */
export const ROOM = { ship: 45, under: 52 } as const

/* When she is in the air they look up, this far off and so many seconds after her; children come nearer than others, but not from farther than `far`. */
export const HEED = { ship: 420, late: [0.2, 2.2], ship_s: [3, 11], waves: 0.34, nearer: 0.3, child: 66, far: 130, grown: 92 } as const

/* A village this many cells beyond the middle of the picture goes on in steps of so many seconds; and one this near to an edge of the picture is still painted, nearer to its foot, where hills lift him up into it. */
export const FAR = { cols: 520, rows: 360, step: 0.06, edge: 24, below: 90 } as const

/* How often one thinks which way to go, and how long before one gives a way up. */
export const WAY = { think: 0.14, near: 1.6, patience: 40 } as const

/* Weights of what a grown one and a child do next. */
export const DEEDS = {
  day: { field: 4.6, water: 1.8, wood: 1.5, fire: 1.5, home: 1.2, talk: 1.7, play: 0 },
  craft: { field: 0, water: 0, wood: 0, fire: 1.4, home: 0.7, talk: 2.4, play: 0 },
  child: { field: 0.5, water: 0.6, wood: 0.4, fire: 0.8, home: 0.7, talk: 0.6, play: 6 },
} as const

export type Deed = keyof typeof DEEDS.day

/* In the morning they come out of their doors after so many seconds. */
export const DAWN = [0.3, 7] as const

/* Seconds a thing takes, at the least and at the most. */
export const LASTS = { hoe: [5, 12], rest: [1.5, 4], draw: [2.5, 5], chop: [5, 11], sit: [9, 34], inside: [5, 24], talk: [5, 13], play: [0.4, 2.4], lay: [1.2, 2.2] } as const

/* How far they go for wood. */
export const WOOD_REACH = 230

/* The sprite: how wide it is, its middle, and the row of the belt, about which one bends. */
export const BODY = { wide: 7, mid: 3, waist: 7 } as const

/* One knocked over lies on his back, so much flatter than he stands, and sits up for the last so many seconds. */
export const FALLEN = { rises: 0.7, flat: 0.7 } as const

/* A stroke with a tool: seconds it takes at the least, and more for some; strokes before one stops for breath; the share of it in which the tool goes up, and that in which it falls. */
export const STROKE = { beat: 1.25, more: 0.09, strokes: 3, up: 0.55, falls: 0.68 } as const

/* When they are at home in the middle of the day as he comes, how far one stands from his door; how far beyond her engines one flees; seconds after which one looks out if she is heard. */
export const ABOUT = { door: [8, 5], flees: 14, hears: 1.5 } as const

/* The sprites, a letter an ink: hair, skin, coat and its shade, belt, legs, feet; `side` looks to the right. */
export type Side = 'front' | 'side' | 'back'

export const GROWN: Record<Side, readonly string[]> = {
  front: ['..hhh..', '.hhhhH.', '.hsssH.', '..ssS..', '.ccccd.', 'cccccdd', 'sccccdS', '..bbb..', '..ccd..', '.cccdd.'],
  side: ['..hhh..', '.hhhhh.', '.Hhsss.', '..HsS..', '..ccd..', '.cccdd.', '.ccdcd.', '..bsb..', '..ccd..', '.cccdd.'],
  back: ['..hhh..', '.hhhhH.', '.hhhhH.', '..hHH..', '.ccccd.', 'cccccdd', 'sccccdS', '..bbb..', '..ccd..', '.cccdd.'],
}
export const CHILD: Record<Side, readonly string[]> = {
  front: ['..hhh..', '.hsssH.', '..ssS..', '..ccd..', '.sccdS.', '..ccd..'],
  side: ['..hhh..', '.hhsss.', '..HsS..', '..ccd..', '..csd..', '..ccd..'],
  back: ['..hhh..', '.hhhhH.', '..hHH..', '..ccd..', '.sccdS.', '..ccd..'],
}
type Step = readonly string[]
export const LEGS: Record<'front' | 'side', readonly Step[]> = {
  front: [['..l.L..', '..l.L..', '..f.f..'], ['..l.L..', '..l.f..', '..f....'], ['..l.L..', '..l.L..', '..f.f..'], ['..l.L..', '..f.L..', '....f..']],
  side: [['..lL...', '..lL...', '..fff..'], ['..l.L..', '.l...L.', '.ff..ff'], ['...lL..', '...lL..', '...ff..'], ['..L.l..', '.L...l.', '.ff..ff']],
}
/* Under a long coat only the hem and the feet are seen. */
export const LONG: Record<'front' | 'side', readonly Step[]> = {
  front: [['.cccdd.', '.cccdd.', '..f.f..'], ['.cccdd.', '.cccdd.', '..f....'], ['.cccdd.', '.cccdd.', '..f.f..'], ['.cccdd.', '.cccdd.', '....f..']],
  side: [['.cccdd.', '.cccdd.', '..ff...'], ['.cccdd.', '.ccccd.', '.f..f..'], ['.cccdd.', '.cccdd.', '...ff..'], ['.cccdd.', '.ccccd.', '.f..f..']],
}
/* One who will not take a thing looks at it so many seconds, then turns his head from side to side, so often a second, till `lasts` is over; the rows of the head of a grown one and a child. */
export const NO = { lasts: 2.5, looks: 0.6, sways: 1.3, turned: 0.45, head: 4, childHead: 3 } as const
/* Meanwhile this stands over his head. */
export const NO_SIGN = { up: 11, rows: ['.wwwwwww.', 'wwrwwwrww', 'wwwrwrwww', 'wwwwrwwww', 'wwwrwrwww', 'wwrwwwrww', '.wwwwwww.', '...ww....', '...w.....'], inks: { w: hex('#efe6d2'), r: hex('#c8402f') } } as const

export const HAT = ['..yyY..', 'yyyyyYY'] as const

export const HAIR: readonly RGB[] = [hex('#2c1d1e'), hex('#4a2c22'), hex('#1f1a28'), hex('#6b4429'), hex('#8d867f')]
export const SKINS: readonly RGB[] = [hex('#d9a27a'), hex('#b97b54'), hex('#8f5a3e'), hex('#6b412f')]
/* Cloth nobody dyed. */
export const PLAIN: readonly RGB[] = [hex('#d8c7a0'), hex('#a98d68'), hex('#7d6450'), hex('#c2a98a'), hex('#8c7a72')]
export const STRAW: RGB = hex('#dcb862')
export const LEG: RGB = hex('#5e4838')
export const FOOT: RGB = hex('#35262a')
export const EDGE: RGB = hex('#181019')
export const SHADE: RGB = [26, 20, 36]
export const CLAY: readonly RGB[] = [hex('#c9794a'), hex('#98522f')]
export const WOOD: readonly RGB[] = [hex('#8c6242'), hex('#5a3c2c')]
export const SHEAF: readonly RGB[] = [hex('#e6c266'), hex('#b98d3e')]
export const HAFT: RGB = hex('#6d4a33')
export const BLADE: RGB = hex('#8e8a94')
/* One made of his iron, and how many of them each piece was enough for. */
export const IRON = { blade: hex('#dfe6ee'), each: 2 } as const

/* The fire by day, flame from the outside in, and how it lights what is about it. Its tongues change `flick` times a second; for one who wants a calm picture fire and smoke go `still` times as fast. */
export const FLAME: readonly RGB[] = [hex('#e2562a'), hex('#ff9a3c'), hex('#ffd76a'), hex('#fff6cf')]
export const FIRE = { half: 3.4, high: 13, glow: 34, far: 95, door: 15, night: 0.5, strong: 0.3, flick: 3, spark: 0.7, still: 0.22 } as const
export const EMBER: RGB = hex('#ffb35a')

/* A fire's light sways in two slow waves: how fast each goes and how much it does. */
export const SWAY = [{ goes: 5.1, much: 0.09 }, { goes: 8.3, much: 0.06 }] as const

/* Smoke: how dense it is at its foot, in how many shades, how far it leans, and which share of the roofs smokes; of the fire and of a roof how high it goes and half its width below and above. */
export const SMOKE = { ink: [226, 222, 230] as RGB, dense: 0.62, shades: 7, lean: 0.34, share: 0.4, fire: { high: 128, from: 2.2, to: 13 }, roof: { high: 46, from: 1.4, to: 6 } } as const
/* How a column bends, how it widens and thins with its height, how fast its curls climb, and how strong they are. */
export const CURL = { slow: 0.23, fast: 0.62, wide: 4, more: 2.5, bends: 1.5, widens: 0.8, thins: 0.85, rows: [3.2, 5], climbs: [1.5, 0.4], base: 0.45, deep: 0.75 } as const

/* Dugouts: half their length and width, how fast they go and turn, seconds they lie still, how often they leave a ring, and where there is room for them: so far from the shore, so many places in so many tries, and a second one from so many houses on. */
export const BOAT = { half: 9, wide: 2.4, pace: 9, turns: 1.1, rests: [9, 34], ring: 11, from: 26, to: 190, tries: 160, spots: 14, least: 4, second: 7 } as const
/* How a dugout is painted: its raised ends and its rim, and how it rides. The one in it leans into his strokes, so many a second (as an angle), once it goes faster than `rows`; his seat is `seat` behind the middle. */
export const RIDE = { ends: 2.5, rim: 0.9, prow: 1.5, bobs: 1.4, bob: 0.7, rows: 1.5, beat: 3.1, lean: 1.2, seat: -3 } as const
export const ROWER = ['.hhh.', '.hsh.', 'ccccd', 'ccccd', '.ccd.'] as const
/* His rod and paddle: how long they are, how the rod rises and its line dips, how far the paddle swings and stands out from the boat, and where its blade begins. */
export const ROD = { long: 9, rise: 0.6, line: 11, dips: 1.3, dip: 0.8, ink: [226, 230, 236] as RGB, dense: 0.45 } as const
export const PADDLE = { long: 8, swing: 4, off: 4.5, blade: 6 } as const
export const HULL: readonly RGB[] = [hex('#a87a52'), hex('#4a2f26'), hex('#6d4a33')]
