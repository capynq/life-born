import type { GameMode, KeptState } from '../../save/boot'

/* A card with a picture: a mode, or a kept universe by its place. */
export type CardSpot = GameMode | number
export type KeptTool = 'out' | 'again'
export type ToolSpot = `${KeptTool}:${number}`

/* What the pointer or the keys can stand on: a card, a small key of a kept universe, the file key, or the two answers to a question. */
export type MenuSpot = CardSpot | ToolSpot | 'file' | 'begin' | 'back'

export type KeptKind = KeptState['kind']

/* Asked before a kept universe is lost: `place` is the one that would go, and the question stands where the card of `mode` stood. */
export interface MenuQuestion {
  kind: 'room' | 'again'
  mode: GameMode
  place: number
}

export interface MenuHands {
  point(spot: MenuSpot): void
  press(spot: MenuSpot): void
}

/* What the menu's elements show of the desk. */
export interface MenuFace {
  spot: MenuSpot
  question: MenuQuestion | null
  /* The choice is made, or a file is being asked about: nothing here can be reached. */
  shut: boolean
  chosen: boolean
  states: readonly (KeptKind | null)[]
}

/* What only the whole save tells of a universe. */
export interface KeptMore {
  peoples: number
  /* The clock will not go on as it was left. */
  pace: 'pause' | 'slower' | null
}
