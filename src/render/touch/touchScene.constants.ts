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
export const SHINES = { rest: 0.55, near: 1.15, gather: 0.7, star: 0.72, starDark: 0.22 } as const
/* His line: how far it hangs, how it swings, and its inks from near to far. */
export const LINE = { hangs: 0.24, swings: 0.05, inks: [C.peach, C.ember, C.rust, C.maroon], steps: 90 } as const
/* The point is held by the hand that comes near: how much it then turns to it. */
export const LEANS = { rest: 0.15, near: 0.85 } as const
/* The hint, from the middle of the hole in art pixels, and one press of it in seconds. */
export const HINT = { y: 66, beatS: 1.4, down: 0.4 } as const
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
/* The Space bar, beside the mouse: the key that does the same. */
export const SPACE_UP = [
  '.###############.',
  '#ooooooooooooooo#',
  '#ooooooooooooooo#',
  '#ooooooooooooooo#',
  '#ooo#ooooooo#ooo#',
  '#ooo#########ooo#',
  '#ooooooooooooooo#',
  '#ooooooooooooooo#',
  '#################',
  '.xxxxxxxxxxxxxxx.',
] as const
export const SPACE_DOWN = [
  '.................',
  '.###############.',
  '#ooooooooooooooo#',
  '#ooooooooooooooo#',
  '#ooooooooooooooo#',
  '#ooo*ooooooo*ooo#',
  '#ooo*********ooo#',
  '#ooooooooooooooo#',
  '#ooooooooooooooo#',
  '#################',
] as const
export const GLOVE = [
  '...##.......',
  '..#oo#......',
  '..#oo#......',
  '..#oo###....',
  '..#oo#oo##..',
  '.##oo#oo#o#.',
  '#oooooooooo#',
  '#oooooooooo#',
  '.#ooooooooo#',
  '..#ooooooo#.',
  '...*******..',
  '...*******..',
] as const
/* The card is never taken for smaller, in art pixels. */
export const LEAST_CARD = 24
