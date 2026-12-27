import type { Land } from '../../systems/world/land'
import type { Cell } from '../land/here'

/* A town of the sim, as its world's map holds it: one that stands, or what is left of one, with the size and the age it had. */
export interface Village {
  id: number
  /* The cell of the world's map it stands on. */
  cell: number
  size: number
  era: number
  purpose: number
}

/* The people of a world and its villages. */
export interface People {
  seed: number
  /* How far their own colours are turned from those of others. */
  hue: number
  /* How much more drive than caution it has, -1 to 1: what it does when a stranger comes. */
  lean: number
  /* What they build with goes by where they live, as in the cities. */
  land: Pick<Land, 'mode' | 'habList' | 'temp' | 'area' | 'hab' | 'habCells'>
  villages: readonly Village[]
  ruins: readonly Village[]
  /* The villages, by their id, that a war has come to. */
  strife?: ReadonlySet<number>
}

/* A village or a ruin that lies on a ground already, about its fire. */
export type Rooted = Pick<Hamlet, 'id' | 'hearth' | 'keepsakes'> & Partial<Pick<Hamlet, 'stands' | 'plots'>>

/* A house on the ground: round when `hd` is 0, else half as long as `hw` along (ux, uy) and half as deep as `hd`. */
export interface Hut extends Cell {
  hw: number
  hd: number
  ux: number
  uy: number
  /* No one walks nearer to its middle than this. */
  r: number
  /* How high it stands on posts over its floor, then its walls and its roof. */
  posts: number
  wall: number
  rise: number
  floor: number
  walls: number
  roof: number
  /* The way from its middle out of its door, a unit long over the ground, and the place before that door. */
  way: { x: number; y: number }
  door: Cell
  out: Cell
  seed: number
}

/* A piece of tilled land: its middle, half its length and width, how it lies, and how wide its strips are. */
export interface Plot extends Cell {
  long: number
  wide: number
  turn: number
  strip: number
  seed: number
}

/* A ring of stones with water in it. */
export interface Well extends Cell {
  r: number
}

/* Where those whom he once gave something do their work. */
export interface Keepsakes {
  well: Well | null
  garden: Plot | null
  /* A small open workshop, its mouth toward the viewer. */
  forge: Cell | null
  /* So many smiths have put iron on the doors and tools of the others. */
  iron: number
}

/* A village as it stands on the ground, in the ground's columns and rows. */
export interface Hamlet {
  id: number
  /* The cell of the world's map it stands on, the same from every ground. */
  cell: number
  seed: number
  hearth: Cell
  /* How high the ground is there. */
  floor: number
  /* How far its houses reach from the hearth. */
  reach: number
  huts: Hut[]
  /* Where each house was given its place, in the order they were built, also one that water or she has taken; null: there was no room. */
  stands: readonly (Cell | null)[]
  plots: Plot[]
  /* Where they draw water, if there is any near. */
  water: Cell | null
  /* Where the way from the fire is kept free of stones: to water that was there before any river. */
  clearTo: Cell | null
  /* One tall bare stone by the fire, left for what they will paint on it. */
  stone: Cell | null
  keepsakes?: Keepsakes
}
