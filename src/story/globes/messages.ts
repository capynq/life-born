import type { RigPrep } from '../../render/closeBodyRig'
import type { Place } from '../grow/places'
import type { StarSurfaceLook } from '../../render/closeStarLook'

/* A world of the system as the worker needs it to make its globe. */
export interface GlobeOrder {
  id: number
  prep: RigPrep
}

/* The world that is to turn its open side to her, in the light and at the time she arrives; `turn` when it is known from before. */
export interface Facing {
  id: number
  lx: number
  ly: number
  time: number
  turn: number | null
}

/* What picture is asked for: radius in cells, the way to the sun, the game's own time. The buffer is an old one to use again. */
export interface GlobeAsk {
  id: number
  r: number
  lx: number
  ly: number
  time: number
  buffer: ArrayBuffer | null
  /* It is a picture beside the one the world is shown by. */
  apart?: boolean
}

/* `gen` counts the systems asked about: a picture of an earlier one is worth nothing any more. */
export type ToGlobes =
  | { type: 'system'; sun: StarSurfaceLook; worlds: GlobeOrder[]; still: boolean; anew: boolean; facing: Facing | null }
  | { type: 'order'; ids: number[] }
  | { type: 'globe'; gen: number; ask: GlobeAsk }
  | { type: 'sun'; gen: number; r: number; turn: number; time: number; buffer: ArrayBuffer | null }

/* A square picture, `size` cells wide with the body in its middle; `made` false while its surface is still to come. */
export interface Picture {
  id: number
  r: number
  size: number
  made: boolean
  /* How far the world is turned beside its own spin, in radians. */
  turn: number
  buffer: ArrayBuffer
  apart?: boolean
  /* What is worth coming down for on it, told once and again when the world has changed. */
  places?: Place[]
  /* Where the old ship may lie on it, told with them. */
  beds?: number[]
}

export interface FromGlobes {
  gen: number
  picture: Picture
}

/* The sun's number among the pictures. */
export const SUN_ID = -1
