import { ERA } from '../../../../systems/world/config'
import type { Cell } from '../../here'

const FIRST = 2

/* The age of a people, one for each era of the simulation's worlds; of those who fly among the stars there is one. */
export const ageOfEra = (era: number): number => FIRST + Math.min(era, ERA.space)

/* How far the place he lies at has come: bare ground, life, and then the ages of its people. */
export const AGE = {
  bare: 0, life: 1, camps: FIRST + ERA.camps, village: FIRST + ERA.villages, kingdom: FIRST + ERA.kingdoms, early: FIRST + ERA.earlyModern, industry: FIRST + ERA.industrial, stars: FIRST + ERA.space,
} as const

/* What may come while he sleeps. */
export type What = 'life' | 'folk' | 'ship' | 'war' | 'fall' | 'fire' | 'rock' | 'dead' | 'sun' | 'ends' | 'dark' | 'moved' | 'ruin'

/* The world he lies on. */
export const HERE = -1

/* Something that is so now. The same thing keeps its key, and wakes him once. */
export interface Omen {
  what: What
  key: string
  /* The planet it is on, by its slot. */
  slot: number
  /* It threatens him or those he sleeps beside. */
  grave: boolean
  /* Where they went, if it is a world of this star. */
  to?: number
  /* Where on this ground it is. */
  at?: Cell
}

/* The age of the place, and how near the next one seems, 0 to 1. */
export interface Age {
  at: number
  near: number
}

/* What one who lies here can know of the years that pass. */
export interface Night {
  age: Age
  omens: readonly Omen[]
  /* The world of this star that is near its end by heat, by its slot. */
  hot: number | null
  /* Years until the star goes out, null if that is not known. */
  end: number | null
  /* On this ground, next to her: the fire of those who live there, and of those who live there or did. */
  home?: Cell
  lost?: Cell
}

export const QUIET: Night = { age: { at: AGE.bare, near: 0 }, omens: [], hot: null, end: null }
