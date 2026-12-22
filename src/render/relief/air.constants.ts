import { C } from '../palette'
import type { DeckKind } from './deck.constants'

/* The air of a world as the page draws it: its colours on the day and night limb and on a limb no star lights, how strongly it whitens the ground near the limb, and the calmer limb of a globe a few pixels wide, where a whole ring of the full colours would outweigh the ground. */
export interface Air {
  day: number
  night: number
  dim: number
  haze: number
  tiny: { day: number; night: number } | null
}

export const DUST_AIR: Air = { day: C.peach, night: C.maroon, dim: C.rust, haze: 1.1, tiny: { day: C.ochre, night: C.navy } }
export const PALE_AIR: Air = { day: C.steel, night: C.navy, dim: C.steel, haze: 1.6, tiny: null }
export const BLUE_AIR: Air = { day: C.cyan, night: C.indigo, dim: C.cyan, haze: 2.2, tiny: null }
export const DECK_AIR: Record<DeckKind, Air> = {
  gas: { day: C.sand, night: C.navy, dim: C.steel, haze: 0.8, tiny: null },
  hot: { day: C.ember, night: C.crust, dim: C.maroon, haze: 0.6, tiny: null },
  ice: { day: C.ice, night: C.indigo, dim: C.cyan, haze: 1.8, tiny: null },
  haze: { day: C.mist, night: C.navy, dim: C.steel, haze: 2.4, tiny: null },
  smother: { day: C.sand, night: C.maroon, dim: C.rust, haze: 1.4, tiny: null },
}
