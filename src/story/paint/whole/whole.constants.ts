import type { RGB } from '../../base/math'

/* The view of the whole system: it has its own marks from `from` of the way on. A round is `faint`, and by `behind` lighter just behind its world, for a share of `fades` of it. A ring stands so far `apart` from a disc and a sign `sign` beside it; so `high` is a name, which stays clear of her `sill`. */
export const LOOK = { from: 0.35, round: [132, 164, 222] as RGB, faint: 0.15, behind: 0.3, fades: 0.35, apart: 4, sign: 9, name: { c: [232, 238, 255] as RGB, high: 16, sill: 40 } } as const

/* The mark about her: the ring's radius, the light round it, and the tip before her nose. */
export const HERS = { r: 10, glow: 20, tip: 3, c: [255, 214, 110] as RGB } as const

/* The way she has flown: a mark every so many cells of space, so many at the most and for so many seconds, `least` as strong where she only coasted; one so far off was not flown. Her fire there, in cells of the picture, and its length in the burn. */
export const WAKE = { apart: 60, most: 90, lasts: 16, least: 0.35, a: 0.8, lost: 900, fire: 9, burn: 26 } as const

/* The dark station she has seen, small: its long hull, and its lamp. */
export const POST = {
  rows: ['...###...', '....#....', '#########', '#.#####.#', '#########', '....#....', '...###...'],
  lamp: ['.........', '.........', '.........', '....#....'],
  c: [150, 164, 196] as RGB,
  light: [255, 200, 110] as RGB,
} as const

/* The old ship he has stood by, small: she leans in what she ploughed up. */
export const HULL = {
  rows: ['......##', '.....##.', '....###.', '...###..', '.####...', '..##....', '########'],
  rust: ['', '', '', '', '.#', '..#', '########'],
  c: [206, 214, 232] as RGB,
  old: [206, 122, 74] as RGB,
} as const
