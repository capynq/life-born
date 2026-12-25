import type { RigPrep } from '../../../../render/closeBodyRig'
import type { Cell } from '../../here'

/* What is asked of the worker before a sleep: the same ground as under her, with where she stands and where life began on it. */
export interface AgesAsk {
  key: number
  prep: RigPrep
  cell: number
  light: { x: number; y: number }
  time: number
  turn: number
  ship: Cell
  from: Cell
}

/* The land under her at every hour of a day and at every age of its wood, so that a sleep is only a mixing of pictures.
   A word of `words`, one for a cell of the picture and each stage of the wood: three bits of light for each of the six hours, five for a day's mean light in quarter steps, one for a crease and seven for what is there.
   A word of `place`: seven bits for when the wood reaches it, nine for how far life must spread to take it (in thirds of a cell), eight for the way to the shoreline (water below 128), six for how cold it is. */
export interface Ages {
  w: number
  h: number
  stages: number
  words: Uint32Array
  place: Uint32Array
  land: Uint8Array
  film: Uint8Array
  tint: readonly [number, number, number]
  /* The materials that are to be seen in it. */
  mats: readonly number[]
  /* Which of the hours is the one the ground is lit by when one is awake, and where the sun then stands. */
  home: number
  hours: readonly Hour[]
  cloudy: boolean
  /* Water has a tide; what is molten has not. */
  tidal: boolean
}

/* A place of the sun: its way over the ground and the sine of its height. */
export interface Hour {
  side: number
  up: number
}

export interface AgesMade {
  kind: 'ages'
  key: number
  ages: Ages
}
