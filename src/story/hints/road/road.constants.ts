import type { Act } from '../cue'

export interface Step {
  act: Act
  /* So often he does it until its picture comes no more. */
  times?: number
  /* It stands beside the road and holds nothing up: it comes when he first stands before it, once these were told. */
  beside?: readonly Act[]
  /* What comes after it goes on at once. */
  leads?: true
}

/* The one road all is told along, in this order. A step waits for those before it. What stands `beside` it may come once those it names are behind him: a new tool or thing is one row here. A deed at a thing within his reach (`AT_HAND`) waits for none of them. */
export const ROAD: readonly Step[] = [
  { act: 'light', beside: [], leads: true },
  { act: 'go' },
  { act: 'land' },
  { act: 'walk' },
  { act: 'take' },
  { act: 'set' },
  { act: 'weld' },
  { act: 'aboard' },
  { act: 'rise' },
  { act: 'scan' },
  { act: 'sleep' },
  { act: 'visit' },
  { act: 'give' },
  { act: 'spring' },
  { act: 'over', times: 2 },
  { act: 'dock' },
  { act: 'out' },
  { act: 'whole' },
  { act: 'map' },
  { act: 'leap' },
  { act: 'lift', beside: ['rise'] },
  { act: 'brake', beside: [], times: 3 },
  { act: 'burn', beside: [] },
  { act: 'fling', beside: [] },
  { act: 'douse', beside: [] },
  { act: 'scoop', beside: ['take'] },
  { act: 'stow', beside: ['take'] },
  { act: 'lay', beside: ['take'] },
  { act: 'melt', beside: ['weld'] },
  { act: 'turn', beside: ['weld', 'scan'] },
  { act: 'crack', beside: ['weld'] },
  { act: 'lead', beside: ['scan'] },
  { act: 'skim', beside: ['scan'] },
  { act: 'haul', beside: ['out'] },
  { act: 'cling', beside: ['out'], times: 2 },
  { act: 'read', beside: ['leap'] },
  { act: 'rod', beside: ['dock'] },
  { act: 'reel', beside: ['dock'] },
  { act: 'steer', beside: [], times: 2 },
  { act: 'line', beside: ['weld'], times: 3 },
  { act: 'shock', beside: ['weld'], times: 3 },
  { act: 'aside', beside: [], times: 2 },
  { act: 'mend', beside: [], times: 2 },
  { act: 'bound', beside: [], times: 2 },
  { act: 'dismount', beside: ['bound'], times: 2 },
  { act: 'sail', beside: [] },
  { act: 'unmask', beside: [] },
]

/* Seconds of quiet: in a new place, after his hands were at something, after a deed that was told of, after one he walked away from, after one he did not follow, and after any before a thing he stands beside. */
export const QUIET = { place: 2.6, calm: 0.8, done: 4, left: 3, vain: 9, near: 1.5 } as const
/* So long a tip stands there, and so long its thing may be out of sight before it is over, `yields` while danger or the moment of another waits, or he walks `away` from it; after `told` seconds he has seen it, and the road goes on after it. */
export const STANDS = { stays: 12, lost: 1.2, yields: 0.3, away: 0.7, told: 2 } as const
/* What he had before him for its whole time and did not do rests so long, twice as long each time, and at the most. What he turned away from, or was only led to, rests from `left` on, twice as long each time up to `far`, and none of it where he stands beside its thing, until he has turned from it `again` and again there. */
export const RESTS = { first: 25, most: 600, left: 20, far: 120 } as const
/* What he stands beside is told `after` so many seconds of going slower than `slow` cells a second. The one that is told `keeps` its place until another is so much nearer, and a door comes after all else. How fast his speed is evened out, and the `most` that counts. */
export const NEAR = { after: 0.5, slow: 16, keeps: 6, door: 1000, evens: 10, most: 100, again: 2 } as const
/* What he needs badly: one who knows the deed and does nothing for so many seconds gets its picture all the same; not followed it rests for `rest`, twice as long each time, and at the `most`; and it is over once it was gone so long. */
export const NEEDS = { waits: 3, rest: 12, most: 48, over: 20 } as const
/* The ring round the first world to go to: it is gone where she is within `over` of its middle, in its own half widths, and goes over to another only when that was so much `nearer` for so `long`, in seconds. The tips that run toward it: how many, how far from it and from each other, not over her, how long they take and how long their arms are; `dim` while her nose is `right`, in radians, and clear once it is `wrong` or, coming on by `lights` a second with a `glow`, as it stops on the course; `beside` another, in its radii from its rim, that is the nearer one. A ring that opens round it once: how far, and in how many seconds. */
export const BEACON = { eager: 3, over: 1.45, nearer: 0.3, long: 10, tips: 3, off: 17, apart: 7, her: 26, beatS: 1.5, arm: 3, edge: 9, next: 0.6, afar: 6, place: 9, map: 9, dim: 0.3, lights: 12, glow: 0.3, right: 0.35, wrong: 0.7, opens: 16, flashS: 0.9, beside: 1.5 } as const
/* The ringed world out of the picture: its radius at the edge from far off and from near by, and its room to the edge. */
export const SMALL = { far: 5, near: 13, in: 9 } as const
/* Of these he thinks first, so that he knows what for: their tip comes after the thought. */
export const THOUGHT: ReadonlySet<Act> = new Set<Act>(['scoop'])
/* So long nothing was told, and a later step need not wait for the ones before it. */
export const PATIENCE = 45

/* Deeds done at a thing: its key stands there by itself until it was done so often. */
export const AT_HAND: ReadonlySet<Act> = new Set<Act>(['land', 'take', 'set', 'weld', 'scoop', 'give', 'stow', 'aboard', 'out', 'lay', 'leap', 'read', 'melt', 'haul', 'cling', 'douse', 'fling', 'turn', 'dock', 'reel', 'rod', 'crack', 'lead', 'mend', 'unmask'])
/* The one he came by is always beside him at first: it is told of once he was away from it, or where nothing earlier on the road is to be done. */
export const DOORS: ReadonlySet<Act> = new Set<Act>(['aboard', 'out'])
export const KNOWS: Partial<Record<Act, number>> & { any: number } = { any: 4, scoop: 1, cling: 8, unmask: 1 }
/* Seconds before the key stands at its thing, and before it comes back to one who knows it and hesitates. */
export const KEY = { after: 0.45, back: 14 } as const
/* The key that leads him from far off: it comes `after` he stood so long or got no farther than `gets` cells, slower than `creeps` a second, and `stays`, or until he went `goes` cells its way. Then it rests, twice as long each time, at the `most`; but who stands so long where it left him sees it `again`. */
export const FAR = { after: 8, gets: 60, creeps: 2, stays: 6, goes: 10, rest: 15, most: 60, again: 15 } as const
/* What is begun and waits for him: what he bears belongs there, or a part is not welded yet. From far off too its key comes back to him, with the way to go. */
export const BRINGS: ReadonlySet<Act> = new Set<Act>(['set', 'stow', 'give', 'weld'])
/* These come back no more. */
export const DONE_WITH: ReadonlySet<Act> = new Set<Act>(['scoop', 'unmask'])
