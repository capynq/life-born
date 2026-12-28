import type { RGB } from '../base/math'
import type { Picture } from '../dash/answer/answer.constants'
import type { Sign } from '../hints/hints.constants'
import type { WishId } from './wishes'

interface Emblem { rows: readonly string[]; c: RGB }

const LAMP: Emblem = { rows: ['..#...#..', '...#.#...', '#..###..#', '..#####..', '..#####..', '...###...', '....#....', '...###...', '.#######.'], c: [255, 214, 130] }
const CLEFT: Emblem = { rows: ['....#....', '...##....', '...#.....', '..##.....', '...##....', '....##...', '...##....', '...#.....', '..#......'], c: [238, 214, 255] }

const EYES: Emblem = { rows: ['#.......#', '##.....##', '#########', '#...#...#', '##..#..##', '#########', '.###.###.', '..#####..', '...###...'], c: [255, 210, 62] }
const CLOTH: Emblem = { rows: ['...###...', '.#######.', '#########', '#..#.#..#', '#..#.#..#', '.#.#.#.#.', '..#.#.#..', '...###...', '....#....'], c: [232, 122, 92] }

export const EMBLEMS = { lamp: LAMP, cleft: CLEFT, eyes: EYES, cloth: CLOTH } as const satisfies Record<string, Emblem>
export type Small = { of: Picture } | { sign: Sign } | { own: keyof typeof EMBLEMS }

/* What he goes for, as the mark at the edge of the picture shows it. */
export const SMALL: Record<WishId, Small> = {
  ground: { of: 'globe' }, mend: { of: 'plate' }, air: { of: 'drop' }, fuel: { of: 'sun' }, up: { sign: 'ship' }, people: { sign: 'home' }, old: { sign: 'spark' },
  wound: { sign: 'well' }, dusk: { sign: 'moon' },
  mask: { own: 'eyes' }, cloak: { own: 'cloth' },
  station: { own: 'lamp' }, yard: { own: 'lamp' }, leap: { own: 'cleft' }, sow: { of: 'drop' }, wait: { sign: 'moon' }, star: { sign: 'leap' }, look: { sign: 'eye' },
}

/* His thought: how long it stands and how soon its second picture comes, how it comes and goes, how high over him, and how long it waits for a quiet moment before the sign stands without it; an empty tank waits less. */
export const THINKS = { s: 5.2, next: 1.3, fades: 0.4, over: 14, waits: 14, needs: 4, top: 34, foot: 48, side: 6, beats: 30, trembles: 10 } as const
/* Its way to its place. */
export const FLIES = 0.7
/* So long the light stands on what came true, and so long a new wish has to be there before it takes the place of the old one. */
export const GLAD = 1.5
/* Then for a moment nothing is wished for. */
export const BEAT = 0.9
export const HOLDS = 1.2
/* So long a ground has had nothing for it in his sight before the sign sends him up and on. */
export const BARE = 2
/* What he may know is looked up so often, in seconds. */
export const LOOKS = 0.2
/* Where the sign stands, from the left and from the foot; in a picture that is narrower than `narrow` it stands `over` her gauges; a click counts within `room` of it. */
export const PLACE = { x: 62, y: 26, narrow: 400, over: 68, eager: 5, dim: 0.92, room: 5 } as const

/* What his body says with a thought: for how long, how soon it comes and goes, how long it waits until he stands, and how near she is to be patted; and how fast his small jump goes up, in cells a second. */
export const GESTURE = { s: 2.4, eases: 0.25, waits: 3, by: 44, leaps: 42 } as const

/* What waits beneath a wish that can not wait: how far beside it, and how dim. */
export const UNDER = { x: 11, y: -15, a: 0.5 } as const

/* The mark at the edge of the picture: how near the thing has to come to be in it, how large the mark is from far off and from near by, and how far off that is, in cells of the ground. */
export const EDGE = { least: 0.72, most: 1.25, near: 60, far: 420, in: 14, comes: 0.35 } as const

/* So long he has flown elsewhere before what stands at this star calls him no more, in seconds; and from how near, in radii of the world it goes round, it does again. */
export const SPELLS = { away: 150, near: 3 } as const
/* From how far off a thing calls him, in cells of a ground, and in radii of the world it is at; it `holds` him that much further, and is `lost` so many seconds after. To go over to another he goes `turns` seconds `better` toward that one, and faster than `slow`, in cells of a ground or radii a second. */
export const HAND = { ground: 300, space: 5, holds: 1.5, lost: 5, turns: 2.5, better: 0.35, slow: { ground: 8, space: 0.08 } } as const
/* With an engine and other parts better than this she flies on safely. */
export const SAFE = { engine: 0.62, part: 0.45 } as const
/* A part no worse than this is only scratched: up in space he thinks nothing of it. */
export const SCRATCHED = 0.8
/* He comes down where he points, if the place that is ringed is further off than this, in radii. */
export const OWN = 0.22
