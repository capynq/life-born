import type { RigPrep } from '../../../../render/closeBodyRig'
import type { Given } from '../../../village/gifts'
import type { People, Rooted } from '../../../village/village'
import type { Lit } from '../../ground/ground'
import type { Cell } from '../../here'
import type { KeptRiver } from '../../../river/keep/course'
import type { YonderAsk } from '../../../yonder/yonder'

/* What is asked of the worker before a sleep: the same ground as under her, with where she stands and where life began on it. */
export interface AgesAsk {
  key: number
  prep: RigPrep
  cell: number
  /* Who lives on this world, if anyone does. */
  people: People | null
  /* What was given to the villages of old. */
  given?: Given
  light: { x: number; y: number }
  time: number
  turn: number
  ship: Cell
  known?: readonly Rooted[]
  stood?: Cell | null
  from: Cell
  isle?: number | null
  /* The spots of this world where he did what lasts: from every ground the land there is as it was then. */
  worked?: readonly number[]
  /* The villages she knew before this ground was first made, as they lie on it. */
  before?: readonly Rooted[]
  sun?: Lit | null
  yonder?: YonderAsk
  /* The rivers that were made on this world. */
  rivers?: readonly KeptRiver[]
}

/* The land under her at every hour of a day and at every age of its wood or of the village on it, so that a sleep is only a mixing of pictures.
   A word of `words`, one for a cell of the picture and each stage of the wood: three bits of light for each of the six hours, five for a day's mean light in quarter steps, one for a crease and seven for what is there.
   A word of `place`: seven bits for when the wood reaches it or the village changes it, nine for how far life must spread to take it (in thirds of a cell), eight for the way to the shoreline (water below 128), six for how cold it is, one for whether the world's own mats take it. */
export interface Ages {
  /* What comes over the land from stage to stage: nothing, its wood, or a village on wooded land. */
  kind: 'bare' | 'wood' | 'homes'
  /* Whether life has come onto its land. */
  living: boolean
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
