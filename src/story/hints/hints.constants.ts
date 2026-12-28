import type { RGB } from '../base/math'
import { PICTURES } from '../dash/answer/answer.constants'
import type { Role } from '../village/roles/role'
import type { Act, Place } from './cue'

/* One key or button; `wasd` are the four of them, `zoom` the two that bring the view near and draw it back, `left`, `right` and `wheel` the mouse's, `aim` the mouse itself as it is moved. */
export type Key = 'minus' | 'equal' | 'zoom' | 'w' | 'a' | 's' | 'd' | 'e' | 'f' | 'q' | 'ad' | 'wasd' | 'shift' | 'space' | 'left' | 'right' | 'wheel' | 'aim' | 'm' | 'i' | 'h' | 'choose' | 'esc' | '1' | '2' | '3' | '4'
export type How = 'press' | 'hold' | 'move' | 'pull'

export interface Way {
  key: Key
  how: How
  /* Pushed with it, to lead what the first one does. */
  and?: Key
  /* The mouse's button, where the mouse is on and does it too. */
  or?: Key
}

export type Sign = 'drop' | 'spark' | 'moon' | 'up' | 'down' | 'eye' | 'ship' | 'flame' | 'arc' | 'rounds' | 'stars' | 'leap' | 'hammer' | 'flower' | 'wave' | 'flask' | 'home' | 'isle' | 'man' | 'hook' | 'plate' | 'rest' | 'bolt' | 'well' | 'cover' | 'mask' | 'sail'

export interface Manner {
  mouse: Way
  keys: Way
  sign?: Sign
}

/* `spring` is a leap and `over` a long one, on a ground and on a station alike. How each act is done, by the mouse and by the keys, and the little picture of what comes of it. */
export const MANNERS: Record<Act, Manner> = {
  light: { mouse: { key: 'w', how: 'hold' }, keys: { key: 'w', how: 'hold' }, sign: 'flame' },
  go: { mouse: { key: 'left', how: 'press' }, keys: { key: 'wasd', how: 'hold' }, sign: 'ship' },
  land: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  brake: { mouse: { key: 's', how: 'hold' }, keys: { key: 's', how: 'hold' }, sign: 'rest' },
  burn: { mouse: { key: 'shift', how: 'hold' }, keys: { key: 'shift', how: 'hold' }, sign: 'ship' },
  walk: { mouse: { key: 'left', how: 'press' }, keys: { key: 'wasd', how: 'press' } },
  take: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'up' },
  set: { mouse: { key: 'left', how: 'pull' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  weld: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'f', how: 'hold' }, sign: 'spark' },
  scoop: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'drop' },
  give: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  stow: { mouse: { key: 'left', how: 'pull' }, keys: { key: 'e', how: 'press' }, sign: 'ship' },
  aboard: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'ship' },
  sleep: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'space', how: 'hold' }, sign: 'moon' },
  lift: { mouse: { key: 'wasd', how: 'press' }, keys: { key: 'wasd', how: 'press' }, sign: 'ship' },
  rise: { mouse: { key: 'left', how: 'press' }, keys: { key: 'shift', how: 'hold' }, sign: 'up' },
  out: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  scan: { mouse: { key: 'right', how: 'hold' }, keys: { key: 'q', how: 'hold', and: 'aim' }, sign: 'eye' },
  spring: { mouse: { key: 'left', how: 'pull' }, keys: { key: 'space', how: 'press' }, sign: 'up' },
  over: { mouse: { key: 'left', how: 'pull' }, keys: { key: 'space', how: 'hold', and: 'wasd' }, sign: 'arc' },
  lay: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  whole: { mouse: { key: 'wheel', how: 'press' }, keys: { key: 'zoom', how: 'press' }, sign: 'rounds' },
  map: { mouse: { key: 'left', how: 'press' }, keys: { key: 'm', how: 'press' }, sign: 'stars' },
  skim: { mouse: { key: 'w', how: 'hold' }, keys: { key: 'w', how: 'hold' }, sign: 'flask' },
  leap: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'space', how: 'hold' }, sign: 'leap' },
  douse: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'drop' },
  fling: { mouse: { key: 'left', how: 'press' }, keys: { key: 'f', how: 'press' }, sign: 'wave' },
  turn: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'f', how: 'hold' }, sign: 'drop' },
  crack: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'f', how: 'hold' }, sign: 'drop' },
  lead: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'f', how: 'hold' }, sign: 'drop' },
  rod: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  read: { mouse: { key: 'right', how: 'hold' }, keys: { key: 'q', how: 'hold' }, sign: 'eye' },
  haul: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'e', how: 'hold' }, sign: 'ship' },
  cling: { mouse: { key: 's', how: 'hold' }, keys: { key: 's', how: 'hold' }, sign: 'down' },
  dock: { mouse: { key: 'e', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'ship' },
  line: { mouse: { key: 'f', how: 'hold', and: 'aim' }, keys: { key: 'f', how: 'hold', and: 'aim' }, sign: 'hook' },
  shock: { mouse: { key: 'f', how: 'hold', and: 'wasd' }, keys: { key: 'f', how: 'hold', and: 'wasd' }, sign: 'bolt' },
  reel: { mouse: { key: 'left', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'hook' },
  melt: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'f', how: 'hold' }, sign: 'spark' },
  steer: { mouse: { key: 'wasd', how: 'hold' }, keys: { key: 'wasd', how: 'hold' }, sign: 'home' },
  visit: { mouse: { key: 'left', how: 'press' }, keys: { key: 'wasd', how: 'hold' }, sign: 'home' },
  bound: { mouse: { key: 'space', how: 'press' }, keys: { key: 'space', how: 'press' }, sign: 'arc' },
  aside: { mouse: { key: 'wasd', how: 'press' }, keys: { key: 'wasd', how: 'press' }, sign: 'arc' },
  mend: { mouse: { key: 'e', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'well' },
  dismount: { mouse: { key: 'e', how: 'press' }, keys: { key: 'e', how: 'press' }, sign: 'down' },
  unmask: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'e', how: 'hold' }, sign: 'mask' },
  sail: { mouse: { key: 'left', how: 'hold' }, keys: { key: 'space', how: 'hold' }, sign: 'sail' },
}

/* The work of his hands. The left button does it whatever the setting, and its sign shows that alone, or the key alone to one who does it by the keys. */
export const BY_HAND: ReadonlySet<Act> = new Set<Act>(['take', 'set', 'stow', 'weld', 'scoop', 'douse', 'lay', 'melt', 'unmask'])

/* Several keys that are drawn as one. */
export const TOGETHER: Partial<Record<Key, readonly Key[]>> = { wasd: ['w', 'a', 's', 'd'], ad: ['a', 'd'], zoom: ['minus', 'equal'] }

/* The keys that take one of the row in hand. */
export const NUMBERS = ['1', '2', '3', '4'] as const satisfies readonly Key[]

/* The tool he holds, as it stands beside its key. */
export const TOOL_SIGNS: Readonly<Partial<Record<string, Sign>>> = { torch: 'spark', glove: 'wave', ball: 'drop', rod: 'bolt' }

/* Held on a world she flies there and looks at it on the way. */
export const ON_WORLD: Way = { key: 'left', how: 'hold' }

/* The hatch at a station is one key both ways, whatever his hand is on. */
export const HATCH: Way = { key: 'e', how: 'press' }

/* With bare shoulders the stone is leant on by walking into it. */
export const LEAN_WAY: Way = { key: 'wasd', how: 'hold' }

/* Flying low she sets down by the key that hops. */
export const DOWN_WAY: Way = { key: 'space', how: 'press' }

/* Her nose is right already: there is only the one key to hold. */
export const AHEAD_WAY: Way = { key: 'w', how: 'hold' }

/* The keys that bring him to what is too far off. */
export const THERE: Way = { key: 'wasd', how: 'press' }
/* And what they bring him to: beside keys to walk by, an arrow of what is done there would be read as the way. */
export const LEADS: Partial<Record<Act, Sign>> = { set: 'ship', stow: 'ship', weld: 'ship', give: 'man', take: 'plate' }

/* How fast a hint comes and goes. */
export const FADES = 9

export interface Told {
  key: Key
  word: string
  /* The button that does it too, where the mouse is on. */
  mouse?: Key
}

/* The keys of the place one is in, one word each, the more useful first; the two that zoom need none. The line above shows the few of them that serve just now. */
export const LINES: Record<Place, readonly Told[]> = {
  none: [],
  waits: [{ key: 'zoom', word: 'look', mouse: 'wheel' }],
  drift: [{ key: 'ad', word: 'turn' }],
  cold: [{ key: 'w', word: 'engine' }, { key: 'ad', word: 'turn' }],
  fly: [{ key: 'wasd', word: 'fly', mouse: 'left' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'shift', word: 'burn' }, { key: 'space', word: 'drift' }, { key: 'zoom', word: 'system', mouse: 'wheel' }, { key: 'm', word: 'stars' }, { key: 'i', word: 'ship' }],
  over: [{ key: 'wasd', word: 'fly', mouse: 'left' }, { key: 'e', word: 'land', mouse: 'left' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'shift', word: 'burn' }, { key: 'space', word: 'drift' }, { key: 'zoom', word: 'system', mouse: 'wheel' }, { key: 'm', word: 'stars' }, { key: 'i', word: 'ship' }],
  by: [{ key: 'wasd', word: 'fly', mouse: 'left' }, { key: 'e', word: 'dock' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'shift', word: 'burn' }, { key: 'space', word: 'drift' }, { key: 'zoom', word: 'system', mouse: 'wheel' }, { key: 'm', word: 'stars' }, { key: 'i', word: 'ship' }],
  down: [{ key: 'shift', word: 'up', mouse: 'left' }],
  low: [{ key: 'wasd', word: 'fly', mouse: 'left' }, { key: 'space', word: 'land' }, { key: 'shift', word: 'up' }, { key: 'f', word: 'fire' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'zoom', word: '', mouse: 'wheel' }],
  foot: [{ key: 'wasd', word: 'walk', mouse: 'left' }, { key: 'e', word: 'hand', mouse: 'left' }, { key: 'f', word: '' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'zoom', word: '', mouse: 'wheel' }, { key: 'i', word: 'ship' }],
  sprung: [{ key: 'wasd', word: 'walk', mouse: 'left' }, { key: 'space', word: 'leap', mouse: 'left' }, { key: 'e', word: 'hand', mouse: 'left' }, { key: 'f', word: '' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'zoom', word: '', mouse: 'wheel' }, { key: 'i', word: 'ship' }],
  rides: [{ key: 'wasd', word: 'ride' }, { key: 'space', word: 'leap' }, { key: 'e', word: 'off' }, { key: 'q', word: 'scan', mouse: 'right' }, { key: 'zoom', word: '', mouse: 'wheel' }, { key: 'i', word: 'ship' }],
  aboard: [{ key: 'wasd', word: 'lift' }, { key: 'e', word: 'out', mouse: 'left' }, { key: 'shift', word: 'up', mouse: 'left' }, { key: 'space', word: 'sleep', mouse: 'left' }, { key: 'zoom', word: '', mouse: 'wheel' }],
  asleep: [{ key: 'space', word: '' }, { key: 'e', word: 'wake' }],
  whole: [{ key: 'wasd', word: 'fly', mouse: 'left' }, { key: 'shift', word: 'burn' }, { key: 'zoom', word: 'back', mouse: 'wheel' }, { key: 'm', word: 'stars' }],
  map: [{ key: 'ad', word: 'turn' }, { key: 'space', word: 'leap', mouse: 'left' }, { key: 'q', word: 'read', mouse: 'right' }, { key: 'm', word: 'back' }],
  stars: [{ key: 'q', word: 'read', mouse: 'right' }, { key: 'm', word: 'back' }],
  held: [{ key: 'e', word: 'out', mouse: 'left' }, { key: 'shift', word: 'leave' }, { key: 'zoom', word: 'system', mouse: 'wheel' }, { key: 'm', word: 'stars' }],
  hull: [{ key: 'ad', word: 'walk', mouse: 'left' }, { key: 'space', word: 'leap' }, { key: 'e', word: 'hand', mouse: 'left' }, { key: 'f', word: '' }, { key: 'zoom', word: '', mouse: 'wheel' }],
  mast: [{ key: 'wasd', word: 'climb', mouse: 'left' }, { key: 'space', word: 'leap' }, { key: 'e', word: 'hand', mouse: 'left' }, { key: 'f', word: '' }],
  drawn: [{ key: 'wasd', word: 'steer' }, { key: 'zoom', word: '', mouse: 'wheel' }],
  gaze: [{ key: 'm', word: 'back' }],
}
export const LINE = { x: 9, y: 8, gap: 11, word: 4, a: 0.62, back: 5, rows: 44, steps: 100 } as const

/* While she flies: how near a world is under her, in its radii; how high over her a hint may stand, as a share of the picture; how clear of her, and how far in on a disc she is not over; how far over herself one stands that is about neither, and over the star map's button, and over the ring she comes down in; how much room a moving picture leaves round her; how much fire still counts as idle, and after so many seconds of it he has flown her; she flies `straight` while she turns slower than that. */
/* Her nose is `wrong` for a way from so far off it, in radians, until it is `right`. */
export const SKY_CUE = { wrong: 0.6, right: 0.25, over: 2.5, high: 0.3, clear: 48, disc: 0.8, self: 26, button: 14, ring: 13, free: 3, idle: 0.1, flown: 1.2, straight: 0.3 } as const
/* The way is long from so many cells of space off; the key of the burn comes `after` so many seconds of flying it without, `again` to one who did it `knows` times; it burns from that share on, and was `felt` after so long. */
export const FAR_OFF = { way: 1500, after: 1.1, again: 6, knows: 3, burns: 0.5, felt: 0.8 } as const
/* On her way to the ringed world she is about to fly past it: within so many of its radii, faster than `fast`, when she would come within reach `soon` and out of it again before she `stays` so many seconds, or has flown past it already; who leaves it from rest is not told. Down to `slow` she was braked; told so many `times` in all. */
export const PASSES = { from: 7, fast: 55, soon: 2.2, stays: 3.2, slow: 34, pressed: 0.3, times: 3 } as const
/* On his first way: of how far off he began he has learned to fly her at that `share`; so many radii nearer count as nearer; and for so many seconds of flying not any nearer he is told again, for so long; `most` times, then it `rests`. He still flies so many seconds after her engine went out. */
export const COMES_TO = { share: 0.8, step: 0.3, astray: 10, told: 12, most: 3, rests: 75, flies: 3 } as const
/* Over a great world of gas: until her tank is so full it is told that she can drink there, and so fast for so many seconds it was done. */
export const SKIM = { full: 0.95, fast: 40, s: 1.5 } as const
/* On a ground: how far over things a hint stands, how far one has walked when one can, and how near a thing, water or the ship is to be offered; so little beyond his reach he still stands beside it, and `byHer` he is by the ship; water is so while her air is below `thirst`, and it is looked for every so many seconds; iron within `reach` keeps him on the ground of his first mending. A moving picture that would come over her or him, so near to its thing, hangs under it. */
export const GROUND_CUE = { ship: 40, pilot: 32, beside: 50, out: 34, walked: 30, left: 14, near: 110, close: 12, byHer: 60, sees: 190, reach: 520, anew: 60, home: 190, water: 200, thirst: 0.6, looks: 0.5, under: 36, folk: 17, stand: 6, mark: 14, company: 75, fire: 420, roof: 30, rock: 34, dam: 18, body: { half: 8, high: 27, laden: 40 }, other: { half: 6, high: 17 }, sheet: { x: 72, y: 84, hang: 22 } } as const
/* Below this her air or her fuel goes before the road. */
export const NEEDY = 0.15

/* As he first steps out: seconds each of her broken parts is ringed, one after the other, then that the view goes to the iron, how softly, and how long its ring stays; who went so many cells has seen enough. How far off iron may lie, how high it is over its foot, and how wide the rings are, how thick, how much of a quarter of them is drawn, how flat they lie, how fast they turn, and from how far they close in. */
export const FIRST_LOOK = { each: 0.7, iron: 1.2, fades: 0.35, stays: 40, steps: 8, lies: 3, ring: { part: 7, iron: 10 }, line: { wide: 1.4, dash: 0.68, flat: 0.85, turns: 0.5 }, closes: 1.6 } as const


/* A way as the four keys walk it, in cells: what counts as level with a place, how wide of an edge it goes if it can, and steps aslant between two edges no shorter than `step`. Only so many legs are laid at once. So far beside a leg he has left it, and a thing so far from where it was is another. */
export const LEGS = { level: 4, wide: [2, 0], step: 12, most: 6, strays: 10, other: 12 } as const

/* The little picture of the line beside its key: how dim it is where the reel is still empty, in how many steps it fills, and how a press too early shakes it. */
export const REEL_SIGN = { dim: 0.28, steps: 18, shakes: 40, far: 1.6 } as const

/* On the map: a hint takes a star with so much room about it, and stands under one that is so near the top, clear of the star itself and all that is told of it. */
export const MAP_CUE = { room: 30, over: 9, high: 74, under: 44, star: 14 } as const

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
  man: { rows: ['..###..', '.#####.', '.#####.', '..###..', '.#####.', '#.###.#', '..###..', '..#.#..', '.##.##.'], c: [236, 240, 250] },
  ship: { rows: ['...#...', '..###..', '.##.##.', '.##.##.', '.#####.', '.#####.', '#######', '##.#.##', '#.....#'], c: [214, 224, 246] },
  flame: { rows: ['....#...', '...##...', '..###.#.', '.####.##', '.#######', '###..###', '###..###', '.##..##.'], c: [255, 176, 84] },
  arc: { rows: ['.....###.....', '...##...##...', '..#.......#..', '.#.......#.#.', '..........#..', '.............', '###.......###', '###.......###', '.##.......##.'], c: [150, 236, 246] },
  rounds: { rows: ['...#####...', '..#.....#..', '.#...#...#.', '#...###...#', '#..#####..#', '#...###...#', '.#...#..##.', '..#....####', '...#####.##'], c: [255, 226, 150] },
  stars: { rows: ['..#......', '.###...#.', '..#......', '......#..', '.....###.', '#...#####', '.....###.', '.#....#..'], c: [226, 232, 255] },
  hammer: { rows: ['.######..', '.#######.', '.######..', '...##....', '...##....', '...##....', '...##....', '...##....'], c: [226, 232, 240] },
  flower: { rows: ['..##.##..', '.###.###.', '..#####..', '.###.###.', '..##.##..', '....#....', '.##.#.##.', '..#####..', '....#....'], c: [170, 232, 120] },
  flask: PICTURES.flask,
  plate: PICTURES.plate,
  rest: { rows: ['###.###', '###.###', '###.###', '###.###', '###.###', '###.###', '###.###'], c: [130, 236, 232] },
  wave: { rows: ['#....#...##..', '.#....#..####', '..#....#.####', '..#....#.####', '..#....#.####', '.#....#..####', '#....#...##..'], c: [150, 236, 246] },
  hook: { rows: ['.......##', '......##.', '.....##..', '#...##...', '#..##....', '#.##....#', '###....##', '.######..', '..####...'], c: [255, 206, 112] },
  bolt: { rows: ['....###', '...###.', '..###..', '.######', '....##.', '...##..', '..##...', '.##....', '.#.....'], c: [186, 170, 255] },
  well: { rows: ['.##...##.', '####.####', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'], c: [255, 128, 128] },
  cover: { rows: ['...##..####', '...##..####', '.......####', '.####..####', '#.##.#.####', '..##...####', '..###..####', '.#..#..####', '#...#..####'], c: [150, 200, 240] },
  mask: { rows: ['#.......#', '##.....##', '###...###', '#########', '#..###..#', '##.###.##', '.#######.', '..##.##..', '...###...'], c: [232, 172, 110] },
  sail: { rows: ['...#####...', '.#########.', '###########', '#..#...#..#', '.#..#.#..#.', '..#.###.#..', '....###....', '.....#.....', '....#.#....'], c: [244, 138, 108] },
  home: { rows: ['.....#...', '......#..', '.....#...', '...##....', '..####...', '.######..', '########.', '.##..##..', '.##..##..'], c: [255, 214, 140] },
  isle: { rows: ['..##.##..', '.#.###.#.', '....#....', '....#....', '...###...', '.#######.', '.........', '##..##..#', '..##..##.'], c: [190, 232, 132] },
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
  1: ['.#.', '##.', '.#.', '.#.', '###'],
  2: ['##.', '..#', '.#.', '#..', '###'],
  3: ['##.', '..#', '.#.', '..#', '##.'],
  4: ['#.#', '#.#', '###', '..#', '..#'],
}
export const LARGE: Record<string, readonly string[]> = {
  a: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  d: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  e: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  f: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  h: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  i: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  m: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  s: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  w: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  1: ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  2: ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  3: ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  4: ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
}
/* What stands on the caps that bear no single letter. */
export const MARKS: Partial<Record<Key, readonly string[]>> = {
  minus: ['#####'],
  equal: ['#####', '.....', '#####'],
  shift: ['...#...', '..#.#..', '.#...#.', '###.###', '..#.#..', '..###..'],
  space: ['#.........#', '#.........#', '###########'],
  choose: ['.#.......#.#', '##.......#.#', '.#..###..###', '.#.........#', '###........#'],
  esc: ['###..##..##', '#...#...#..', '##...#..#..', '#.....#.#..', '###.##...##'],
}

/* The ring of a leave: cool and two cells thick, outside her outline, so that it is never taken for the warm ring of what `E` does. */
export const LEAVE_RING = { out: 6, thick: 2, ink: [190, 236, 255], dim: 0.45, lit: 1 } as const
