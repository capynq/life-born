import type { Body } from './clear'
import type { Sign } from './hints.constants'

/* What a hint can show, each an act of the pilot's own hand. */
export type Act = 'light' | 'go' | 'land' | 'walk' | 'take' | 'set' | 'weld' | 'scoop' | 'give' | 'stow' | 'aboard' | 'sleep' | 'rise' | 'out' | 'scan' | 'spring' | 'over' | 'lay' | 'whole' | 'map' | 'leap' | 'read' | 'melt' | 'haul' | 'cling'

/* An act that can be done right now, and in cells of the picture the top of the thing it is about. */
export interface Cue {
  act: Act
  x: number
  y: number
  /* Too far off for his arms: the keys take him there first. */
  far?: boolean
  /* Of two such at one thing both are shown side by side, until they are learned. */
  pair?: boolean
  /* The very spot, where the hint itself has to stand off from it. */
  to?: { x: number; y: number }
  /* Those it never hides. */
  clear?: readonly Body[]
  /* What comes of it here, where that is not what mostly comes of it. */
  sign?: Sign
}

/* Where one is, as far as the keys are concerned; `none` has no keys to show. `whole` is the view of her whole system, `map` the stars with a leap in hand, `stars` without one, `gaze` from the ground. `held`: she lies at a dark station; `hull`: he is out on it. */
export type Place = 'none' | 'waits' | 'drift' | 'cold' | 'fly' | 'over' | 'down' | 'low' | 'foot' | 'sprung' | 'aboard' | 'asleep' | 'whole' | 'map' | 'stars' | 'gaze' | 'held' | 'hull'

/* What a scene tells of what can be done in it. */
export interface Tells {
  readonly place?: Place
  /* All that can be done now, the most wanted first. */
  cues?(): readonly Cue[]
}
