import type { RGB } from '../base/math'
import { PICTURES } from '../dash/answer/answer.constants'
import type { Role } from '../village/roles/role'
import type { Act, Place } from './cue'

/* One key or button; `wasd` are the four of them, `left`, `right` and `wheel` the mouse's. */
export type Key = 'w' | 'a' | 's' | 'd' | 'e' | 'f' | 'q' | 'ad' | 'wasd' | 'shift' | 'space' | 'left' | 'right' | 'wheel' | 'm' | 'i'
export type How = 'press' | 'hold' | 'move' | 'pull'

export interface Way {
  key: Key
  how: How
  /* Pushed with it, to lead what the first one does. */
  and?: Key
  /* The mouse's button, where the mouse is on and does it too. */
  or?: Key
}

export type Sign = 'drop' | 'spark' | 'moon' | 'up' | 'down' | 'eye' | 'ship' | 'flame' | 'arc' | 'rounds' | 'stars' | 'leap' | 'hammer' | 'flower' | 'wave' | 'flask' | 'hook'

export interface Manner {
  mouse: Way
  keys: Way
  sign?: Sign
}

/* `spring` is a leap and `over` a long one, on a ground and on a station alike. How each act is done, by the mouse and by the keys, and the little picture of what comes of it. */
export const MANNERS: Record<Act, Manner> = {
  light: { mouse: { key: 'w', how: 'hold' }, keys: { key: 'w', how: 'hold' }, sign: 'flame' },
  go: { mouse: { key: 'left', how: 'press' }, keys: { key: 'wasd', how: 'press' }, sign: 'ship' },
  land: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  walk: { mouse: { key: 'left', how: 'press' }, keys: { key: 'wasd', how: 'press' } },
  take: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'up' },
  set: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  weld: { mouse: { key: 'left', how: 'move' }, keys: { key: 'f', how: 'hold', and: 'wasd' }, sign: 'spark' },
  scoop: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'drop' },
  give: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  stow: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'ship' },
  aboard: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'ship' },
  sleep: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'space', how: 'hold' }, sign: 'moon' },
  rise: { mouse: { key: 'left', how: 'press' }, keys: { key: 'shift', how: 'hold' }, sign: 'up' },
  out: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  scan: { mouse: { key: 'right', how: 'hold' }, keys: { key: 'q', how: 'hold' }, sign: 'eye' },
  spring: { mouse: { key: 'left', how: 'pull' }, keys: { key: 'space', how: 'press' }, sign: 'up' },
  over: { mouse: { key: 'left', how: 'pull' }, keys: { key: 'space', how: 'hold', and: 'wasd' }, sign: 'arc' },
  lay: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  whole: { mouse: { key: 'wheel', how: 'press' }, keys: { key: 'wheel', how: 'press' }, sign: 'rounds' },
  map: { mouse: { key: 'left', how: 'press' }, keys: { key: 'm', how: 'press' }, sign: 'stars' },
  skim: { mouse: { key: 'w', how: 'hold' }, keys: { key: 'w', how: 'hold' }, sign: 'flask' },
  leap: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'space', how: 'hold' }, sign: 'leap' },
  douse: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'drop' },
  fling: { mouse: { key: 'left', how: 'press' }, keys: { key: 'f', how: 'press' }, sign: 'wave' },
  turn: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'f', how: 'hold' }, sign: 'drop' },
  read: { mouse: { key: 'right', how: 'hold' }, keys: { key: 'q', how: 'hold' }, sign: 'eye' },
  haul: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'e', how: 'hold' }, sign: 'ship' },
  cling: { mouse: { key: 's', how: 'hold' }, keys: { key: 's', how: 'hold' }, sign: 'down' },
  dock: { mouse: { key: 'e', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'ship' },
  line: { mouse: { key: 'f', how: 'hold', and: 'wasd' }, keys: { key: 'f', how: 'hold', and: 'wasd' }, sign: 'hook' },
  melt: { mouse: { key: 'left', how: 'move' }, keys: { key: 'f', how: 'hold' }, sign: 'spark' },
}

/* The tool he holds, as it stands beside its key. */
export const TOOL_SIGNS: Readonly<Partial<Record<string, Sign>>> = { torch: 'spark', glove: 'wave', ball: 'drop' }

/* Held on a world she flies there and looks at it on the way. */
export const ON_WORLD: Way = { key: 'left', how: 'hold' }

/* The hatch at a station is one key both ways, whatever his hand is on. */
export const HATCH: Way = { key: 'e', how: 'press' }

/* With bare shoulders the stone is leant on by walking into it. */
export const LEAN_WAY: Way = { key: 'wasd', how: 'hold' }

/* Two hints at one thing stand so far to its left and right, and their middle so far within the picture, in cells. */
export const PAIR = { apart: 30, edge: 66 } as const

/* The keys that bring him to what is too far off. */
export const THERE: Way = { key: 'wasd', how: 'press' }

/* Seconds a hint waits, by itself and for some acts; how often one does a thing until it rests; when it comes back beside someone who hesitates; and how long it stays before another may have its turn. The small key alone stands there until it was done `keys` times as often. */
export const TIMES = { after: 0.45, rests: 3, keys: 2, back: 14, stays: 10, away: 5, fades: 9 } as const
export const AFTER: Partial<Record<Act, number>> = { go: 3, walk: 1.2, aboard: 8, rise: 2, out: 0.8, over: 0.2, lay: 0, cling: 0, douse: 0.6, fling: 3, whole: 5, map: 6, dock: 0.3, leap: 1.2, skim: 0.6, turn: 0.8, line: 1.2 }
export const RESTS: Partial<Record<Act, number>> = { light: 1, walk: 1, scoop: 1, go: 2, land: 2, aboard: 2, sleep: 1, rise: 2, out: 1, whole: 2, map: 2, leap: 2, read: 2, cling: 4, skim: 2, dock: 2, turn: 2, line: 3 }
/* Once they are known these come no more, or only so late, and the key alone has no time of its own. */
export const BACK: Partial<Record<Act, number>> = { scoop: Infinity }

export interface Told {
  key: Key
  word: string
  /* The button that does it too, where the mouse is on. */
  mouse?: Key
}

/* The quiet line above: the keys of the place one is in, one word each; the wheel alone needs none. */
export const LINES: Record<Place, readonly Told[]> = {
  none: [],
  waits: [{ key: 'wheel', word: 'look' }],
  drift: [{ key: 'ad', word: 'turn' }],
  cold: [{ key: 'w', word: 'engine' }, { key: 'ad', word: 'turn' }],
  fly: [{ key: 'wasd', word: 'fly', mouse: 'left' }, { key: 'shift', word: 'burn' }, { key: 'space', word: 'drift' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'i', word: 'ship' }, { key: 'wheel', word: 'system' }, { key: 'm', word: 'stars' }],
  over: [{ key: 'wasd', word: 'fly', mouse: 'left' }, { key: 'shift', word: 'burn' }, { key: 'space', word: 'drift' }, { key: 'e', word: 'land', mouse: 'left' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'i', word: 'ship' }, { key: 'wheel', word: 'system' }, { key: 'm', word: 'stars' }],
  by: [{ key: 'wasd', word: 'fly', mouse: 'left' }, { key: 'shift', word: 'burn' }, { key: 'space', word: 'drift' }, { key: 'e', word: 'dock' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'i', word: 'ship' }, { key: 'wheel', word: 'system' }, { key: 'm', word: 'stars' }],
  down: [{ key: 'shift', word: 'up', mouse: 'left' }],
  low: [{ key: 'wasd', word: 'fly', mouse: 'left' }, { key: 'space', word: 'land' }, { key: 'shift', word: 'up' }, { key: 'f', word: 'fire' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'wheel', word: '' }],
  foot: [{ key: 'wasd', word: 'walk', mouse: 'left' }, { key: 'e', word: 'hand', mouse: 'left' }, { key: 'f', word: '' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'i', word: 'ship' }, { key: 'wheel', word: '' }],
  sprung: [{ key: 'wasd', word: 'walk', mouse: 'left' }, { key: 'space', word: 'leap', mouse: 'left' }, { key: 'e', word: 'hand', mouse: 'left' }, { key: 'f', word: '' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'i', word: 'ship' }, { key: 'wheel', word: '' }],
  aboard: [{ key: 'wasd', word: 'lift' }, { key: 'space', word: 'sleep', mouse: 'left' }, { key: 'shift', word: 'up', mouse: 'left' }, { key: 'e', word: 'out', mouse: 'left' }, { key: 'wheel', word: '' }],
  asleep: [{ key: 'space', word: '' }, { key: 'e', word: 'wake' }],
  whole: [{ key: 'wasd', word: 'fly', mouse: 'left' }, { key: 'wheel', word: 'back' }, { key: 'm', word: 'stars' }],
  map: [{ key: 'ad', word: 'turn' }, { key: 'space', word: 'leap', mouse: 'left' }, { key: 'q', word: 'read', mouse: 'right' }, { key: 'm', word: 'back' }],
  stars: [{ key: 'q', word: 'read', mouse: 'right' }, { key: 'm', word: 'back' }],
  held: [{ key: 'e', word: 'out', mouse: 'left' }, { key: 'shift', word: 'leave' }, { key: 'wheel', word: 'system' }, { key: 'm', word: 'stars' }],
  hull: [{ key: 'ad', word: 'walk', mouse: 'left' }, { key: 'space', word: 'leap' }, { key: 'e', word: 'hand', mouse: 'left' }, { key: 'f', word: '' }, { key: 'wheel', word: '' }],
  mast: [{ key: 'wasd', word: 'climb', mouse: 'left' }, { key: 'space', word: 'leap' }, { key: 'e', word: 'hand', mouse: 'left' }, { key: 'f', word: '' }],
  gaze: [{ key: 'm', word: 'back' }],
}
export const LINE = { x: 9, y: 8, gap: 11, word: 4, a: 0.62, back: 5, rows: 44, steps: 100 } as const

/* While she flies: how near a world is under her, in its radii; how high over her a hint may stand, as a share of the picture; how clear of her; how far over herself one stands that is about neither, and over the star map's button; how much room a moving picture leaves round her; and how much fire still counts as idle. */
export const SKY_CUE = { over: 1.5, high: 0.3, clear: 48, self: 26, button: 14, free: 3, idle: 0.1 } as const
/* Over a great world of gas: until her tank is so full it is told that she can drink there, and so fast for so many seconds it was done. */
export const SKIM = { full: 0.95, fast: 40, s: 1.5 } as const
/* On a ground: how far over things a hint stands, how far one has walked when one can, and how near a thing, water or the ship is to be offered; water is so while her air is below `thirst`, and it is looked for every so many seconds. A moving picture that would come over her or him, so near to its thing, hangs under it. */
export const GROUND_CUE = { ship: 40, pilot: 32, beside: 50, byHer: 8, out: 34, walked: 30, near: 110, home: 190, water: 200, thirst: 0.6, looks: 0.5, under: 36, folk: 17, stand: 6, smoke: 70, company: 75, fire: 420, roof: 30, rock: 34, dam: 18, body: { half: 8, high: 27, laden: 40 }, other: { half: 6, high: 17 }, sheet: { x: 72, y: 84, hang: 22 } } as const

/* A way as the four keys walk it, in cells: what counts as level with a place, how wide of an edge it goes if it can, and steps aslant between two edges no shorter than `step`. Only so many legs are laid at once. So far beside a leg he has left it, and a thing so far from where it was is another. */
export const LEGS = { level: 4, wide: [2, 0], step: 12, most: 6, strays: 10, other: 12 } as const

/* The little picture of the line beside its key: how dim it is where the reel is still empty, in how many steps it fills, and how a press too early shakes it. */
export const REEL_SIGN = { dim: 0.28, steps: 18, shakes: 40, far: 1.6 } as const

/* On the map: a hint takes a star with so much room about it, and stands under one that is so near the top. */
export const MAP_CUE = { room: 30, over: 9, high: 74, under: 44 } as const

export const INK = {
  face: [30, 34, 54],
  side: [12, 14, 26],
  edge: [196, 206, 230],
  letter: [238, 242, 255],
  lit: [255, 214, 110],
  dark: [6, 8, 16],
} as const satisfies Record<string, RGB>

/* Little pictures of what comes of an act. */
export const SIGNS: Record<Sign, { rows: readonly string[]; c: RGB }> = {
  drop: { rows: ['...#...', '...#...', '..###..', '.#####.', '.#####.', '#######', '#######', '.#####.', '..###..'], c: [120, 206, 255] },
  spark: { rows: ['....#....', '.#..#..#.', '..#...#..', '....#....', '##.###.##', '....#....', '..#...#..', '.#..#..#.', '....#....'], c: [255, 226, 150] },
  moon: { rows: ['..###..', '.##....', '##.....', '##.....', '##.....', '###...#', '.#####.', '..###..'], c: [255, 232, 170] },
  up: { rows: ['...#...', '..###..', '.#####.', '#######', '..###..', '..###..', '..###..'], c: [255, 220, 120] },
  down: { rows: ['..###..', '..###..', '..###..', '#######', '.#####.', '..###..', '...#...'], c: [255, 220, 120] },
  eye: { rows: ['...#####...', '.##.....##.', '#...###...#', '#...###...#', '#...###...#', '.##.....##.', '...#####...'], c: [130, 236, 232] },
  ship: { rows: ['...#...', '..###..', '.##.##.', '.##.##.', '.#####.', '.#####.', '#######', '##.#.##', '#.....#'], c: [214, 224, 246] },
  flame: { rows: ['....#...', '...##...', '..###.#.', '.####.##', '.#######', '###..###', '###..###', '.##..##.'], c: [255, 176, 84] },
  arc: { rows: ['.....###.....', '...##...##...', '..#.......#..', '.#.......#.#.', '..........#..', '.............', '###.......###', '###.......###', '.##.......##.'], c: [150, 236, 246] },
  rounds: { rows: ['...#####...', '..#.....#..', '.#...#...#.', '#...###...#', '#..#####..#', '#...###...#', '.#...#..##.', '..#....####', '...#####.##'], c: [255, 226, 150] },
  stars: { rows: ['..#......', '.###...#.', '..#......', '......#..', '.....###.', '#...#####', '.....###.', '.#....#..'], c: [226, 232, 255] },
  hammer: { rows: ['.######..', '.#######.', '.######..', '...##....', '...##....', '...##....', '...##....', '...##....'], c: [226, 232, 240] },
  flower: { rows: ['..##.##..', '.###.###.', '..#####..', '.###.###.', '..##.##..', '....#....', '.##.#.##.', '..#####..', '....#....'], c: [170, 232, 120] },
  flask: PICTURES.flask,
  wave: { rows: ['#....#...##..', '.#....#..####', '..#....#.####', '..#....#.####', '..#....#.####', '.#....#..####', '#....#...##..'], c: [150, 236, 246] },
  hook: { rows: ['.......##', '......##.', '.....##..', '#...##...', '#..##....', '#.##....#', '###....##', '.######..', '..####...'], c: [255, 206, 112] },
  leap: { rows: ['........#..', '........#..', '###...#####', '.......###.', '####...###.', '......##.##', '.###.......'], c: [255, 232, 170] },
}

/* What a gift makes of someone, in one small picture. */
export const COMES: Record<Role, Sign> = { smith: 'hammer', carrier: 'drop', gardener: 'flower' }

/* Letters in cells: the small ones of the quiet line, and the few larger ones on a drawn key. */
export const SMALL: Record<string, readonly string[]> = {
  a: ['.#.', '#.#', '###', '#.#', '#.#'],
  b: ['##.', '#.#', '##.', '#.#', '##.'],
  c: ['.##', '#..', '#..', '#..', '.##'],
  d: ['##.', '#.#', '#.#', '#.#', '##.'],
  e: ['###', '#..', '##.', '#..', '###'],
  f: ['###', '#..', '##.', '#..', '#..'],
  g: ['.##', '#..', '#.#', '#.#', '.##'],
  h: ['#.#', '#.#', '###', '#.#', '#.#'],
  i: ['#', '#', '#', '#', '#'],
  k: ['#.#', '#.#', '##.', '#.#', '#.#'],
  l: ['#..', '#..', '#..', '#..', '###'],
  m: ['#...#', '##.##', '#.#.#', '#...#', '#...#'],
  n: ['#..#', '##.#', '#.##', '#..#', '#..#'],
  o: ['.#.', '#.#', '#.#', '#.#', '.#.'],
  p: ['##.', '#.#', '##.', '#..', '#..'],
  q: ['.##.', '#..#', '#..#', '#.#.', '.#.#'],
  r: ['##.', '#.#', '##.', '#.#', '#.#'],
  s: ['.##', '#..', '.#.', '..#', '##.'],
  t: ['###', '.#.', '.#.', '.#.', '.#.'],
  u: ['#.#', '#.#', '#.#', '#.#', '###'],
  v: ['#.#', '#.#', '#.#', '#.#', '.#.'],
  w: ['#...#', '#...#', '#.#.#', '#.#.#', '.#.#.'],
  y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
}
export const LARGE: Record<string, readonly string[]> = {
  a: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  d: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  e: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  f: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  m: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  s: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  w: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
}
export const SHIFT_MARK = ['...#...', '..#.#..', '.#...#.', '###.###', '..#.#..', '..###..'] as const
export const SPACE_MARK = ['#.........#', '#.........#', '###########'] as const

/* The ring of a leave: cool and two cells thick, outside her outline, so that it is never taken for the warm ring of what `E` does. */
export const LEAVE_RING = { out: 6, thick: 2, ink: [190, 236, 255], dim: 0.45, lit: 1 } as const
