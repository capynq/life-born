import { M } from '../../render/closer/mats.constants'

/* The ways of the water are found on squares of so many cells; `wander` is how far the ground is taken higher or lower than it is, so that a stream winds over a plain, and `patch` how wide such a place is. `slice` squares are looked at in a step. All water goes round the place where she comes down: `off` cells about it count as a hill so high. */
export const DRAIN = { side: 4, wander: 3.4, patch: 0.9, slice: 5200, off: 40, hill: 60 } as const

/* How a stream runs: cells a second on even ground, with a slope and with much water behind it; how far ahead it looks for its way and how soon it turns; how wide it is at its spring and further down, how much its banks differ, the least it is so that no cell of its way is dry, how much wider a whole lake makes it, and what a cell of its way costs of its water; in a furrow it goes no higher than `climb` over its spring, and `back` places back it is told where it comes from. On a ground that is made anew it has wetted its banks for so many seconds at once. */
export const RUN = { pace: 24, steep: 9, most: 84, press: 18, ahead: 4, turn: 5.5, from: 1.3, least: 1.5, wide: 2.8, by: 240, uneven: 1.7, cost: 1.5, strong: 900, flood: 2, lake: 2400, near: 7, climb: 8, track: 16, renews: 24, back: 4 } as const

/* A hollow deeper than this fills before the stream goes on: so many cells a second, never slower than so many seconds in all; larger ones than `most` cells swallow it, and its brim is looked for so many levels down. What a cell of it costs, how deep one no longer stands, and how much its shore wanders over even ground and how finely. */
export const HOLLOW = { deep: 4, brims: 4, rate: 1500, most: 9000, kept: 12000, cost: 0.12, drown: 5, uneven: 2.2, shore: 5 } as const

/* Where the ground rises so many levels before a stream it cuts its bed: how steeply its banks go up from there, how far over the ground beside it they are followed, and how many cells at most. */
export const CUT = { from: 2, steep: 1.3, over: 4, wide: 11 } as const

/* The shore of a lake comes in by so many cells at most and by no more than this share of its half width, how finely it does, how near its mouth it does not, and how much more where the lake sinks. */
export const SHORE = { most: 5, share: 0.22, fine: 2.4, mouth: 12, ebbs: 0.8 } as const

/* How the wet goes out from the water: seconds to a cell in the stream and beside it, how much slower with every cell, how far over dry land where life is and where none is and over snow, what a step up costs, and at which share of the way a throw of water begins. */
export const SOAK = { flood: 0.09, wet: 0.09, slows: 0.016, dry: 36, bare: 9, snow: 15, up: 0.7, greens: 1.5, blooms: 5, ticks: 30, buckets: 1024, thrown: 0.6 } as const

/* Ice under heat: how many cells are struck in a second and how much water each gives, how much of it sets a stream free; water stands within `core` cells and further out with every second in one place, up to so much of the reach, until the heat is `off` it. The earth is bared over this share of the reach, and unevenly over so much more. */
export const ICE = { strikes: 4200, gives: 0.9, frees: 260, core: 5, grows: 3.2, whole: 0.75, off: 18, bares: 0.3, frays: 0.75 } as const

/* What stays hot smokes: how long, how many clouds a second from one hot place and from a pool and how much wider than its water it smokes, how far apart the places are. */
export const STEAMS = { lasts: 7, each: 1.5, pool: 46, wide: 14, apart: 9, most: 26 } as const

/* The ground beside running water: how far snow is gone and how frayed its edge is, how far the land is bare earth where nothing grows and how many pebbles lie in it, how wide it is green where life is, and how far within its bank water is no longer pale and reaches to the knee. */
export const BANK = { melts: 6, frays: 0.5, bare: 7, pebbles: 0.9, green: 36, blooms: 0.05, shoal: 1.2, knee: 3 } as const

/* A river that has run for long: after how many tenfolds of a year it is old, the steps in which that is seen, how many cells wider it is then on either side, from so far below its spring, and the years before which nobody sees a change: no ground is made anew under his eyes. */
export const AGED = { decades: 5, stages: 4, wider: 3.2, from: 60, sees: 3000 } as const

/* A kept way leaves out what lies no further off than so many cells, and is written down every so many seconds while it runs. So many are kept of one ground beside that of its lake, so many grounds of a world where no lake ran out, and so many where one did. */
export const KEEP = { off: 1.2, every: 1.5, least: 14, runs: 6, grounds: 16, lakes: 32 } as const

/* Earth under heat: from which strength it is scored, how wide, how many cells in a step, and how far apart the places of a furrow are kept. */
export const FURROW = { from: 0.4, r: 4.5, strikes: 14, every: 4 } as const

/* Heat leads a stream whose head is no further from it than so, and feeds one that runs so near. */
export const LEADS = { far: 170, same: 40 } as const

/* An arm of a river at rest: how near its bank her fire must have been, how far from its way a pool still is one of it, how far from there it has gone when the water follows, and how much of it comes. */
export const ARMS = { bank: 14, pool: 150, parts: 22, gives: 420 } as const

/* A lake in the hills behind a stone: how much of its surface it keeps when it runs out and how much water each cell gives, in how long and in how many steps to a cell of its height. */
export const TARN = { keeps: 0.3, gives: 1.2, seconds: 11, steps: 4, first: 260 } as const

/* Where one lies: on so many of the landings there may be one, how far from where she comes down, and how large; how even the ground must be for it, how far off any shore, how far its water may come back, how long and how near to her its water must run, but not over her. Then its shape: its bays, how large each is to it, how far off its middle and how they bend. Then its bowl: how deep and how uneven, or it falls into puddles as it sinks, how high its rim over the ground where the stone lies and over the water, how wide the rim is and the gap for the stone, and where rock shows. What grows and stands keeps `clears` cells off. */
export const SITE = {
  salt: 500, share: 0.64, draws: 90, near: 78, far: 205, r: 19, more: 9, looks: 12, even: 12, shore: 6, long: 70, toward: 0.18, clear: 20, winds: 3, back: 14,
  bays: 3, bay: { r: 0.78, less: 0.14, turn: 2.3 }, off: 0.62, wide: 1.5, ragged: { bend: 9, by: 9, foot: 1.5 },
  deep: 6, bed: { from: 0.92, more: 0.16, bend: 14 }, dam: 1, crest: 3.4, rough: 2.6, rim: 20, gap: 6, rocks: 0.6, leans: 0.17, bare: 1.05, clears: 9,
} as const

/* What seeps by the stone: how far it is seen, how wide it wets the ground and how much further that is green, how much sooner snow is gone from it than from a river, and how wide its bed stays bare. */
export const TRAIL = { long: 190, wet: 4.4, green: 8, melts: 1.6, bed: 2.8 } as const

/* The stone: how large it is, how long one pushes until it goes and how soon it settles back, how far the water takes it, how much sooner heat goes through one of ice and in how many seconds what floats off is gone, and how near a place must be to mean it. */
export const PLUG = { r: 8, heaves: 1.7, slips: 0.6, rides: 150, melts: 0.5, floats: 5, hit: 13 } as const

/* It wants to be leaned on: as he comes so near it shivers every so many seconds for so long, and lets drops by. */
export const SHIVER = { near: 74, every: 2.1, lasts: 0.55, drops: 16 } as const

/* His shoulder: how near he must be to a thing, how much farther his gear reaches, how near a press must be to it, how far off he stands to it, on how many sides he looks for a dry place and how level that is, and from how far a hint leads to it. */
export const LEAN = { seen: 190, reach: 19, gear: 4, press: 12, into: 0.7, stands: 13, ways: 16, even: 5 } as const

/* What the scanner's light finds of a lake that is held back: how near before him it looks for what seeps from it, and how large that and the stone are to it. */
export const SCENT = { ahead: 60, seep: 9, stone: 12 } as const

export const SPRAY = [214, 238, 246] as const
export const STEAM = [236, 244, 250] as const

export const SNOWS: ReadonlySet<number> = new Set([M.snow, M.snowDark, M.seaIce, M.iceWall, M.iceDark])
export const SANDS: ReadonlySet<number> = new Set([M.sand, M.sandDark, M.wetSand])
export const ROCKS: ReadonlySet<number> = new Set([M.rockA, M.rockB, M.rockC])
export const EARTHS: ReadonlySet<number> = new Set([M.dry, M.meadow, M.grassA, M.grassB, M.grassC, M.moss, M.mud])
