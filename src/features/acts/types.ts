import type { ActKind, ActRecord, ActWhy } from '../../systems/acts'

export const ACTS_ID = 'acts'

/* `featureState.acts`, made by the first act: the acts in the order applied, and the number of the last one. */
export interface ActsState {
  seq: number
  rows: ActRecord[]
}

export interface ActCommand {
  kind: ActKind
  sysId: number
  slot: number
  /* A cell of the world's land map, row * MAP_COLS + col. */
  cell: number
  strength: number
}

export interface ActDone extends ActCommand {
  seq: number
  hostId: number
  took: boolean
  why: ActWhy
  year: number
}

declare module '../../engine/commands' {
  interface CommandMap {
    act: ActCommand
  }
}

declare module '../../engine/events' {
  interface EventMap {
    actDone: ActDone
  }
}
