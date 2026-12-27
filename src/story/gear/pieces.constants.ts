import type { Force } from '../force/force'

export const PILOT_PLACES = ['hand', 'belt1', 'belt2', 'belt3', 'back', 'boots', 'helmet'] as const
export const SHIP_PLACES = ['nose', 'belly', 'left', 'right', 'heart', 'skin'] as const

export type Place = (typeof PILOT_PLACES)[number] | (typeof SHIP_PLACES)[number]

export interface GearRow {
  forces: readonly Force[]
  /* A load is borne in the arms and thrown; it is worn nowhere. */
  load?: true
  /* Worn from the start, and never taken off. */
  always?: Place
  /* It is not turned on the living. */
  spares?: true
  /* Cells a blow of it reaches about its place, and how strong it is; for a push, cells a second. */
  reach: number
  strength: number
  /* It gathers while the press lasts, so many seconds until it is full, and strikes once. */
  charge?: number
}

/* A new piece is one row here. The torch spares the living: it is never aimed at people. The ship's hooks reach in steps of space. The line answers no force: it is shot, and moves by its own rope. Nor is the rod led to one thing: it is raised, and strikes what is before it. */
export const PIECES = {
  torch: { forces: ['heat'], always: 'hand', spares: true, reach: 4, strength: 1 },
  hooks: { forces: ['pull'], always: 'belly', reach: 6.4, strength: 1 },
  glove: { forces: ['push'], reach: 120, strength: 165, charge: 0.3 },
  line: { forces: [], reach: 215, strength: 1 },
  rod: { forces: [], reach: 62, strength: 1, charge: 0.6 },
  ball: { forces: ['water'], load: true, reach: 20, strength: 1 },
} as const satisfies Record<string, GearRow>

export const STAGES = 3

/* The places one takes in hand by number. */
export const ROW: readonly Place[] = ['hand', 'belt1', 'belt2', 'belt3']
