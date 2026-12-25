import type { Cell } from '../land/here'

/* What is asked for of a ground beyond the land itself: which way the cleft lies from the landing, and how the world pulls. */
export interface YonderAsk {
  south: boolean
  pull: number
}

/* The world of her first star the cleft runs on. Its cell of the map is chosen when that star is entered; -1 where it is on the world of the old ship and she has no place yet. */
export interface CleftPlace {
  slot: number
  moon: number
  south: boolean
  spot: number
}

/* One old boot print: which foot, and the way it went. */
export interface OldPrint extends Cell {
  left: boolean
  way: number
}

/* What the ground makers put on a ground for the one who leaps. */
export interface Yonder {
  /* Where the hoops stand, and the old prints that end there. */
  hoops: Cell
  prints: OldPrint[]
  /* The islands of rock, the last of them the one with the lump. */
  isles: Cell[]
  lump: Cell
}

/* An islet off a shore. */
export interface Islet extends Cell {
  gem: boolean
}
