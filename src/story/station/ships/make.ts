import type { Plate } from '../look/plate'
import type { Dyes } from '../look/yard/inks'
import type { Hard, Spot } from '../plans/plan'
import type { Hull } from '../yard/growth'

/* A plate on her back as one sees it from the side: its two edges, where her back is there, and its foot. */
export interface SeatBox { x0: number; x1: number; top(x: number): number; foot(x: number): number }

/* Something of her that comes once she is so far, 0 to 1, and between which columns it lies. */
export interface Moment { at: number; x0: number; x1: number }

/* A window with light in it: a round one, a long one, or a garden behind glass; `w` and `h` are half of its width and height. */
export interface HerPane extends Spot { kind: 'round' | 'long' | 'garden'; w: number; h: number; salt: number }

/* A way out of her machine, from the yard's middle, and how large it is. */
export interface Burn extends Spot { k: number }

/* How a ship is made: all that the yard, the folk, the crane and the pilot have to know of her. A plate is a number, whose meaning only she knows. */
export interface Make {
  /* Her nose, her tail, and the axis her machine pushes along. */
  readonly x0: number
  readonly x1: number
  readonly mid: number
  /* Between how many ribs her plates sit, and how far she reaches with the first of them. */
  readonly bays: number
  /* Up to which of them she stands from the first day: a pilot finds a place for a plate there. */
  readonly first: number
  tail(bays: number): number
  /* All her plates, in the order they are put on. */
  readonly order: readonly number[]
  /* On her back, where a pilot can reach it, and between which of the ribs. */
  isBack(seat: number): boolean
  bayOf(seat: number): number
  seat(seat: number): SeatBox
  /* Between which columns a plate is seen. */
  span(seat: number): readonly [number, number]
  readonly moments: readonly Moment[]
  /* How high her back is there, where one stands. */
  ridge(x: number): number
  /* Her lowest places, where she rests on the slip. */
  readonly feet: readonly Spot[]
  /* Looks for them one at a time: else whoever asks first waits for all. */
  settles(): Generator<void>
  /* How far she is, from her nose on: there they are at work. */
  edge(hull: Hull): number
  /* What of her one can stand on, and whether a place on her side means her back. */
  hard(hull: () => Hull): readonly Hard[]
  back(hull: Hull, x: number, y: number): number | null
  lay(p: Plate, hull: Hull): Generator<void>
  /* Only what stands before one who is on her back. */
  before(p: Plate, hull: Hull): Generator<void>
  /* One plate alone, as it hangs in the crane or goes with him. */
  lone(p: Plate, seat: number): void
  panes(hull: Hull): readonly HerPane[]
  readonly burns: readonly Burn[]
}

/* How a yard and its ship look: how she is made, how far she is, whose colours they have, and their sign, row by row. */
export interface ShipLook { make: Make; hull: Hull; dyes: Dyes; sign: readonly string[] }
