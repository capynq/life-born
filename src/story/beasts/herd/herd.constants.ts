import type { PlanName } from '../body/kind'

type Span = readonly [number, number]

/* How fast a build goes when it wanders and when it runs for its life, in cells a second, and how many live together. */
export interface Habit {
  readonly walk: number
  readonly run: number
  readonly many: Span
  readonly young: Span
}

export const HABITS: Readonly<Record<PlanName, Habit>> = {
  stag: { walk: 11, run: 58, many: [5, 8], young: [1, 2] },
  ox: { walk: 8, run: 44, many: [4, 6], young: [1, 2] },
  shell: { walk: 6, run: 26, many: [3, 5], young: [1, 2] },
  strider: { walk: 12, run: 62, many: [5, 9], young: [1, 3] },
  boar: { walk: 10, run: 46, many: [5, 8], young: [2, 3] },
  wool: { walk: 8, run: 42, many: [6, 9], young: [1, 3] },
  neck: { walk: 10, run: 50, many: [3, 5], young: [1, 1] },
  crawler: { walk: 9, run: 42, many: [4, 7], young: [1, 2] },
  cat: { walk: 13, run: 66, many: [1, 1], young: [0, 0] },
  hound: { walk: 14, run: 60, many: [2, 3], young: [0, 0] },
}

/* How soon a beast turns, walking and running, in radians a second; how soon it falls into a pace and out of it; how soon it gets up or lies down, and its head goes to the grass and up again. */
export const MOVES = { turn: 2.4, turnRun: 5.2, starts: 2.6, stops: 4, lies: 1.5, low: 2.6, up: 6, look: 5, rises: 13, swings: 9, crawls: 1.5, falls: 5, stands: 1.7, shakes: 34, pull: 230, winds: 0.12, crouches: 3.4, bristles: 5 } as const

/* So far from side-on one stands at most, in radians. */
export const STANDS = 0.42

/* A run begins between these shares of the pace it runs at, and a stride is so long for each cell of its leg. */
export const STRIDE = { from: 0.4, to: 0.75, walk: 1.36, run: 2.88, crawl: 1.6 } as const

/* How long it is at one thing, in seconds. */
export const SPELLS = {
  graze: [3.5, 9], look: [1.4, 3.4], step: [3, 9], lie: [14, 30], drink: [5, 10], play: [3, 6], watch: [2.2, 4.5], numb: [4, 9],
} as const satisfies Readonly<Record<string, Span>>

/* Seconds: within these each has found another thing to do once the herd goes elsewhere or the ground is another. */
export const TURNS_S = 3

/* Out of a hundred: how often it looks up after it grazed, lies down, or a young one runs about. */
export const ODDS = { look: 0.42, lie: 0.09, play: 0.2 } as const

/* The herd: how long it stays at a place, how far from its home it goes, how wide it stands, how often it goes to drink, how far water may be for that; from how far off it goes to its place without a stop. */
export const HERD = { stays: [24, 50], roams: [24, 85], wide: 15, more: 5.5, drinks: 0.3, water: 190, room: 1.15, beside: 6.5, trek: 55, walks: 60, closer: [1, 0.7, 0.45, 0.25], huddles: 11 } as const

/* Cells: from where it lifts its head at one who walks up, from where it runs; how much farther if he runs or a ship is in the air, how much less if he stands still. */
export const WARY = { sees: 74, flees: 40, runs: 1.5, still: 0.62, ship: 3.6, fire: 90, torch: 1.7, bold: 0.6, keen: 1.4, home: 1.7, varies: 0.15, close: 0.82 } as const

/* One who stands still is minded less and less, down to this share less; it is lost sooner than won. */
export const USED = { most: 0.55, grows: 0.025, fades: 0.05, still: 4 } as const

/* How often one is fed at the least before it knows him; how much each time makes the herd used to him; how much more it minds everything for each it lost; what food in his arms leaves of its dread, and a ride on one of another herd. */
export const WINS = { least: 2, each: 0.28, lost: 0.35, food: 0.5, rides: 0.7 } as const

/* How long after the first the others start, how far they run at least and at most, how long they stay away, and how far off it has to be before they come home. */
export const FRIGHT = { starts: 0.38, lasts: 2.4, most: 7, safe: 2.6, away: [11, 20], home: 1.5 } as const

/* The ground a beast stands on: how deep it wades, how high a step it takes within `ahead` cells, how far from the rim, a house and the ship it keeps. */
export const FOOTING = { step: 7, rim: 26, top: 46, ship: 30, wreck: 4, crown: 5, ahead: 9, thinks: 0.16, homes: 0.7, refuge: 220, shut: 0.8 } as const
/* How far aside it looks for a way past what bars it. It goes round on one side, for `keeps` seconds after its way was clear, and turns back toward where it would go only where it is free `wider` than that. */
export const TURNS = [0, 0.35, 0.75, 1.2, 1.7, 2.3, 2.8] as const
export const ROUND = { keeps: 0.9, wider: 1.7, close: 2.5, first: [0.05, 0.2, 0.45, 0.75] } as const

/* A way round what no straight line passes: so many squares of the ground are looked at in one frame, so near is there, so near a corner it turns to the next, and after so many seconds without coming nearer it looks again, so many times. */
export const TRAIL = { ground: 900, meets: 9, near: 5, after: 1.6, tries: 3 } as const

/* Farther from what one sees than this they stir up nothing. */
export const AFAR = { cols: 430, rows: 290 } as const

/* Where a herd lives: how far from where he comes down, how much even ground it needs, how clear of houses and trees: of so many rings about it at most a share lies under leaves, and the clearer the better. */
export const HOME = { near: 105, far: 215, step: 11, ways: 26, round: [26, 17, 11], even: [5, 8, 12], hearth: 92, trees: 3, tree: 15, open: [14, 28, 42], leafy: 0.12, clear: 3, apart: 130, second: 0.55, farther: 340 } as const

/* Over the end of a ground: a herd stays behind once all of it is so far beyond, a new one lives so far from all that was seen, and only where there are fewer than so many. In each frame it is looked for in so many `rounds`. */
export const RIMS = { leaves: 30, fresh: 95, most: 3, rounds: 3 } as const

/* How many kinds a world has. */
export const KINDS = { two: 0.3, three: 0.75 } as const

/* The dust under a run, the drops of one that wades. */
export const DUST = { every: 0.11, r: 1.1, grow: 4.4, a: 0.3, life: 0.75, ring: 0.7, still: 0.55 } as const

/* He never goes faster than this; a leap from one place to another is no pace. */
export const PACE_MOST = 110

/* How soon his pace is taken for what it is, a second. */
export const SMOOTH = 6

/* `&beasts`: how many grounds are looked at for a herd, and how far one lies from the next. */
export const SOUGHT = { most: 40, apart: 431 } as const
