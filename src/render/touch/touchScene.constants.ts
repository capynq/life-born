import { C } from '../palette'

/* Where he floats, from the middle of the view in shares of its height, and how tall he is there: far from the point, and as he touches it. */
export const HERO = { far: { x: 0.44, y: 0.2, size: 0.29, lean: -0.08 }, near: { size: 0.25, lean: -0.5 }, arm: { x: -0.96, y: -0.28, long: 0.43 } } as const
/* He comes out of his ship so small, in seconds after the card was chosen. */
export const COMES = { from: 0.7, to: 3.1, small: 0.05 } as const
/* The hole comes to the middle of the view, and the ship lies back to hers. In seconds; hers in shares of the height. */
export const PAN = { from: 0.05, to: 2.4 } as const
export const SHIP_LIES = { x: 0.6, y: 0.33 } as const
/* How he hangs in space, in art pixels. */
export const BOB = { x: 2.6, y: 3.4, turn: 0.05 } as const
/* From this nearness on all trembles, so many times a second. */
export const TREMBLE = { from: 0.62, hz: 17, most: 1.3 } as const
/* How far his arm is stretched as he comes near. */
export const ARM = { from: 0.12, to: 0.72 } as const
/* The hole falls into the point in this share of the gathering. */
export const FALLS_IN = 0.72
/* The light on him: from the point as he comes near, and what is left of it as all is drawn in. */
export const SHINES = { rest: 0.55, near: 1.15, gather: 0.7, star: 0.72, starDark: 0.22, spark: 1.1 } as const
/* All that was drawn in is a spark at his finger: it is there from this share of the gathering on, comes in so many seconds and beats like a heart, `hz` a second and never below `rest`; it grows as long as one waits, and with each beat a faint ring goes out so far. `glow` its light, `core` its arms, in art pixels. */
export const SPARK = { from: 0.86, comesS: 0.3, hz: 1.1, rest: 0.55, glow: 13, strong: 1.6, grows: 12, core: 3, growsS: 6, ring: 30, dim: 0.7, inks: [C.white, C.starWhiteBlue, C.starBlue] } as const
/* His line: how far it hangs, how it swings, and its inks from near to far. */
export const LINE = { hangs: 0.24, swings: 0.05, inks: [C.peach, C.ember, C.rust, C.maroon], steps: 90 } as const
/* The point is held by the hand that comes near: how much it then turns to it. */
export const LEANS = { rest: 0.15, near: 0.85 } as const
/* The Space bar under the point, its middle from there in shares of the hole's shadow: one press of it in seconds, how long it goes down and stays so, and what of it the ring takes to go again. */
export const HINT = { y: 0.9, beatS: 2.6, down: 0.16, up: 0.74, goes: 0.12, still: 0.6 } as const
/* The bar in art pixels: its half width and height, how deep it stands and how far it goes down, and the sign on it. */
export const BAR = { half: 25, high: 13, deep: 4, down: 3, sign: { half: 11, y: 5, high: 3 }, mouse: 12 } as const
/* The hole's own ring grows bright from the bar up both its sides: so thick, and so many steps a round. */
export const FILL = { thick: 1.4, steps: 900, comes: 8 } as const
/* Anything else was pressed: the bar shakes so far and so often in so many seconds, and is bright. */
export const NUDGE = { far: 3, times: 3, lit: 0.25 } as const
export const HINT_INKS: Record<string, number> = { '#': C.mist, o: C.deep, '*': C.starYellow, '.': C.slate, x: C.void }
export const MOUSE_UP = [
  '...#####...',
  '..#oo#oo#..',
  '.#ooo#ooo#.',
  '.#ooo#ooo#.',
  '.#ooo#ooo#.',
  '.#########.',
  '.#ooooooo#.',
  '.#ooooooo#.',
  '.#ooooooo#.',
  '.#ooooooo#.',
  '..#ooooo#..',
  '...#####...',
] as const
export const MOUSE_DOWN = [
  '...#####...',
  '..#**#oo#..',
  '.#***#ooo#.',
  '.#***#ooo#.',
  '.#***#ooo#.',
  '.#########.',
  '.#ooooooo#.',
  '.#ooooooo#.',
  '.#ooooooo#.',
  '.#ooooooo#.',
  '..#ooooo#..',
  '...#####...',
] as const
/* The card is never taken for smaller, in art pixels. */
export const LEAST_CARD = 24
