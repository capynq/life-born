import { hex } from '../../base/math'

/* While the drone draws him the four keys lead it. A place for so many cells of roof, so level at least and so far apart; the next one a key leads to lies at least so far its way, and what lies aside counts so much more; a held key goes on after so many seconds, and then every so many; and for how long he is heard. */
export const LED = { every: 34, level: 3, apart: 26, least: 4, aside: 1.4, firstS: 0.32, nextS: 0.15, mostS: 9 } as const
/* The place it takes him to, as he sees it: four corners round where he will stand, how wide and high, and how they breathe; nearer than `edge` to the border of the picture it is not in sight. */
export const MARK = { c: hex('#ffd880'), half: 8, high: 22, arm: 3, breath: 1.5, rate: 5, glow: 13, edge: 12 } as const
/* The drone's small picture of the place, while that is out of sight: so many cells to one of its own at least, and never wider; how far under him, for over him are his keys, and how it comes. */
export const SCOPE = { c: hex('#7fb4d8'), lit: hex('#ffd880'), per: 8, wide: 96, under: 10, afterS: 0.3, inS: 0.5, fill: 0.2, rim: 0.75, others: 0.5, rate: 5, glow: 9 } as const
