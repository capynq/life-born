import type { Cell } from '../land/here'

export type Force = 'heat' | 'cut' | 'push' | 'pull' | 'water' | 'grow' | 'shock' | 'ward'
export type By = 'pilot' | 'ship' | 'world'

export interface Dir {
  x: number
  y: number
}

/* How a tool is led while it is held: the pointer in the ground's picture, or the way the keys push. */
export interface Lead {
  x: number
  y: number
  wx: number
  wy: number
  mouse: boolean
}

export interface Blow {
  force: Force
  at: Cell
  /* The way it goes, a unit long; none: outward from `at`. */
  dir: Dir
  reach: number
  strength: number
  by: By
  /* Only on a blow that was sent, and none struck by hand: how often it has been passed on. */
  hop?: number
  /* It is running water that pushes. */
  flows?: boolean
  /* Only where someone holds the tool. */
  lead?: Lead
}

export interface Target {
  at: Cell
  /* From the place pointed at to it, in cells of the picture. */
  off: number
  /* Where one walks to use a thing on it, and whether one is near enough from a place. */
  stand: Cell
  near(from: Cell): boolean
  /* It lives: nothing but a held press that has wound up, or the world, may strike it. */
  harms?: boolean
  /* A press on it has always meant this: it is not waited for whether the press is held. */
  atOnce?: boolean
  /* Once begun it goes on while either is down, the button or the key, whichever began it. */
  either?: boolean
  /* How far it reaches about its place, in cells. */
  wide?: number
  /* A spark goes to it before all else, and through it as if it were not there. */
  metal?: boolean
  /* A spark goes there only where nothing better is near. */
  poor?: boolean
  /* Where it is seen in the ground's picture, for what does not stand on the ground. */
  seen?(): { x: number; y: number }
  /* Where a blow would send it. */
  goes?(blow: Blow): Cell
  begin?(blow: Blow): void
  hit(blow: Blow, dt: number): void
  /* Nothing is left to do with it. */
  over?(): boolean
}

export interface Answerer {
  /* The nearest of its own under a place of the picture that answers this force, asked by a piece that reaches so far. */
  aim(force: Force, x: number, y: number, reach: number): Target | null
  /* All of its own that a blow of the world reaches, `reach` cells about a place. */
  around?(force: Force, at: Cell, reach: number): Target[]
  /* What of its own one would turn this force on from a place, wherever it is seen. */
  ahead?(force: Force, from: Cell): Target | null
  /* What goes on in them by itself, whether anybody is there or not. */
  rest?(dt: number): void
}
