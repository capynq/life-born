import { M } from '../../render/closer/mats.constants'

/* Houses by the size the sim gives a town: so many at the least, so many more each time it is twice `unit`, and at the most. */
export const HOUSES = { least: 5, more: 1.7, unit: 0.004, most: 13, era: 3 } as const

/* Where houses stand: not nearer to the hearth than `from`, `apart` between two, in so many tries each; and how large one is at the least beside its body, and by how much more; water may `lap` so far in under one he knew. */
export const STAND = { from: 38, spread: 17, apart: 8, tries: 60, even: 5, shore: 6, before: 52, turn: 0.9, south: 0.55, step: 9, loose: 26, first: 2, least: 0.9, grown: 0.22, lap: 4 } as const

/* The bodies a house can have: half its front, half its depth (0 round), its walls, its roof, and how high it stands on posts. */
export const BODIES = {
  tent: { hw: 10, hd: 0, wall: 1, rise: 18, posts: 0 },
  round: { hw: 12.5, hd: 0, wall: 9, rise: 14, posts: 0 },
  cottage: { hw: 15, hd: 9.5, wall: 10, rise: 11, posts: 0 },
  longhouse: { hw: 24, hd: 10, wall: 9, rise: 12, posts: 0 },
  cube: { hw: 13, hd: 10, wall: 16, rise: 0, posts: 0 },
  stilt: { hw: 13, hd: 9, wall: 9, rise: 11, posts: 5 },
  townhouse: { hw: 14, hd: 10, wall: 16, rise: 12, posts: 0 },
} as const

/* The way in, in cells of the picture. */
export const DOOR = { half: 2, high: 8, seen: 0.2 } as const

/* Things of a village get owners from here on, between those of stones and those of trees. */
export const FIRST_OWNER = 2600
/* So many each village may use. */
export const OWNERS = 60
/* The well's own among them, and that of the stakes after it. */
export const WELL_OWNER = 46
export const FORGE_OWNER = 51

/* Tilled land: how many pieces, how far out, how large, how many tries; and how rough its edge is. `keeps`: they give one up when less of it than this is left. */
export const PLOTS = { least: 4, more: 0.4, from: 62, to: 168, long: 46, wide: 27, tries: 120, strip: 10, ragged: 0.2, even: 10, apart: 6, share: 0.86, keeps: 0.7 } as const

/* A river draws them: how far from it new people lay their fire and how near her that may be, how far from its middle its bank is walked on, from how near and how strongly it draws a house, how far from its middle a field lies, how many of its cells lie between two places of its way, and how many fields those have by it who do not live by the land. */
export const BANKS = { fire: 62, berth: 120, edge: 16, house: 110, pull: 0.35, field: 40, every: 10, fields: 2 } as const

/* The fire is laid on the nearest even place, and not close to where she stood before them; one that burns there stays as long as so much about it is dry. */
export const HEARTH_SEEK = { berth: 226, step: 7, most: 260, r: 34, even: 5, houses: 3, keeps: 10 } as const

/* A village can be walked to where land lies so far from its fire in enough of the ways, and no deep water between. */
export const REACHED = { far: 190, ways: 16, least: 3 } as const

/* How far they go for water. */
export const WATER_REACH = 250

/* The well that water given to them has become: how wide it is and how much wider for each gift more, its rim, how high, how far from the fire, first on the side toward the viewer; it keeps so far from where she stands. So many can draw at it, and so often they rather go there than to the shore. */
export const WELL = { r: 5.5, more: 0.8, most: 4, rim: 2, wall: 4, from: 27, to: 74, turn: 0.55, berth: 60, places: 7, drawn: 0.75 } as const

/* The room well and garden keep: to a house, to a field and to each other; and how level their ground is. */
export const KEEPSAKES = { hut: 2, plot: 2, apart: 4, even: 4 } as const

/* The garden that green has become: half its length and width, how much longer for each gift more, what grows there and the stakes about it. */
export const BED = { long: 13, wide: 8, more: 4, most: 4, strip: 4, blooms: 0.6, from: 24, to: 110, turn: 2.5, stake: 3, apart: 7, flowers: [M.blossom, M.gold, M.canvas, M.peopleA], leaves: [M.leafA, M.garden] } as const

/* The workshop of a smith: half its length and depth, walls, roof and chimney, the room about it, how far from his own door it may stand; its mouth and where the anvil stands before it. */
export const FORGE = { hw: 8, hd: 4, wall: 9, rise: 4, r: 10, clear: 3, flue: { r: 1.7, off: 5, over: 9 }, from: 14, to: 70, turn: 1.2, mouth: { half: 4, high: 7, off: -1 }, before: 8 } as const

/* The leaf of a door that iron went into, and its bands. */
export const SHOD = { leaf: M.steelA, band: M.tileA, bands: [1, 5], to: 0 } as const

/* The bare stone near the fire: how far from it, how wide, thick and high it is, and the room about it. */
export const STONE = { from: 24, to: 40, half: 5.5, deep: 1.6, high: 17, rise: 2, r: 7, clear: 5, ways: 24, owner: 50 } as const

export const PATHS = { half: 1.7, sway: 7, step: 0.8 } as const
export const HEARTH = { r: 5, stones: 9, worn: 17, logs: 3, log: 10.5 } as const

/* What grows on the strips: ripe, green, cut and freshly turned; the second is the ground between its rows. */
export const SOWN: readonly (readonly [number, number])[] = [[M.cropA, M.cropC], [M.cropB, M.furrow], [M.cropC, M.mud], [M.furrow, M.mud], [M.cropD, M.furrow], [M.cropA, M.furrow]]

/* Trees and stones keep this far from houses, from the hearth and from tilled land. */
export const CLEAR = { hut: 5, out: 13, hearth: 26, plot: 3, way: 7 } as const

/* How far beyond the houses the wood is felled, the share of trees that is left, and how much farther shadows and ways of a village reach. */
export const FELLED = { out: 95, left: 0.2, margin: 60 } as const

/* How a village comes while one sleeps, in shares of the whole of it: the ground worn about its first fire, the way to the water, trees that fall, one house after the other from its floor up, and the tilled land. */
export const COMES = {
  worn: { r: 27, at: 0.06 }, path: { from: 0.1, wide: 0.15 }, falls: { from: 0.06, wide: 0.5, chance: 0.06 }, huts: { from: 0.3, to: 0.76 }, builds: 0.055, shade: 2.2, fields: { from: 0.72, wide: 0.12, each: 0.14 }, beside: 7,
} as const

/* So far beyond the picture a village still sends something into it: light to the sides and above, smoke from below. */
export const AIR = { side: 60, top: 30, foot: 170 } as const

/* What is left of a town that fell: at the most so many on one ground; which share of the wall's pieces still stands, how high at the most and how long each is; posts, black from the fire, a beam that came down, and the share of the ways one can still make out. */
export const RUINS = { most: 3, stands: 0.62, high: 8, piece: 2.4, thick: 1.3, posts: 5, post: 0.75, beam: { half: 7, thick: 0.8, off: 0.7 }, char: { from: 0.32, ash: 0.5, edge: 0.45 }, patch: 6, rubble: 0.05, spill: 1.35, left: 0.42 } as const

/* From a click this near to a village, in cells of the world's map, she comes down beside it. */
export const NEAR_CLICK = 10

/* The land about a village that is looked at for room, and how many cells farther one goes for a village in open country. */
export const ROOMY = { cols: 2, rows: 2, worth: 24 } as const

/* The cells of the map the made ground reaches to either side and up and down. */
export const IN_SIGHT = { cols: 7, rows: 4 } as const

/* What hides the fire from there: trees so near to the way to it, more of them the farther on, each this much of a house; a house nearer than `crowds` in his view crowds it; how much worse it is to have deep water between, to be round the side or farther off. She sets down this far to the side of straight before it, so far beyond the outermost houses, and never nearer than this to a house, the hearth or a field; a thing on the ground keeps `thing` clear of a wall. */
export const ASIDE = { more: 120, most: 215, over: 90, step: 9, ways: 32, lean: 0.9, sight: 1, crown: 7, cone: 0.12, leaf: 0.12, view: 0.7, crowds: 110, crowd: 2, swims: 50, turned: 0.25, farther: 0.004, hut: 34, hearth: 46, field: 42, thing: 6 } as const

/* Where there is no room by a village she comes down on the nearest land beyond: rings so far apart, and how far out they go. */
export const BEYOND = { step: 14, most: 1200 } as const

/* How long she waits over a world for word of its villages, and he in his sleep; and how long he sleeps on, at the most while one comes up about him, and while smoke rises far off. */
export const PATIENCE = { landing: 3, waking: 9, raising: 26, afar: 5 } as const

/* Smoke of a people beyond the picture: how far from its edges its foot stands, how high and wide it is and how long it takes to rise; `threads` are the columns of villages that stand within so many cells of the map `together`. From nearer than `near` cells one sees the village itself. By keys she must be held against the edge of the land for `push` seconds, within `toward` of the way there. */
export const AFAR = {
  side: 34, top: 88, foot: 14, high: 66, from: 1.2, to: 6.5, half: 22, seen: 0.5, near: 60, rises: 3.6, pace: 0.7, together: 9, push: 0.45, toward: 0.7, ember: 15, lit: 0.55,
  threads: [{ off: 0, back: 0, tall: 1 }, { off: 15, back: 3, tall: 0.72 }, { off: -13, back: 2, tall: 0.58 }],
  haze: { wide: 62, high: 13, dense: 0.34, thin: 0.68, swell: 0.36, fine: 1.1, tall: 6, drifts: 0.6, ink: [206, 212, 228] },
} as const satisfies Record<string, unknown>

/* Firewood by a house, a rack with cloth on it, a stack of what they cut. */
export const WOODPILE = { off: 5, hw: 4.5, hd: 2, wall: 5 } as const
export const RACK = { half: 5, high: 8 } as const
export const STACK = { off: 6, r: 5.5, rise: 8 } as const

/* The dyes of peoples: about red, as wide as from orange to violet; none is the colour of straw. */
export const DYE = { from: 0.93, wide: 0.32, strong: 0.62, light: 0.5 } as const

/* The towns of a world are read again no sooner than after this. */
export const WATCH_MS = 1500
