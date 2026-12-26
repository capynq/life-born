import type { Cradle } from '../../features/acts/cradle'
import type { BeltState } from '../belt/kept'
import type { Deed } from '../deeds/deeds'
import type { FlightState } from '../flight/flight'
import type { NeedsState } from '../flight/needs'
import type { GearState } from '../gear/gear'
import type { FindsState } from '../hands/finds'
import type { VoyageState } from '../jump/voyage'
import type { LoreState } from '../lore/lore'
import type { Watered } from '../river/keep/log'

/* What a save keeps of a Story besides the universe: her star, how she is and where she flies. */
export interface StoryState {
  cradle: Cradle
  /* The game's own time when she came to this star: its worlds go round from where they stood then. */
  since: number
  /* How far her first world is turned beside its own spin; null while its surface was still to come. */
  turn: number | null
  flight: FlightState
  needs: NeedsState
  /* What she has taken from which ground, and what is known of the old ship. */
  finds?: FindsState
  /* What the pilot has learned; it outlasts her star. */
  lore?: LoreState
  /* What the ship has learned to do, and the stars she knows. */
  grown?: VoyageState['grown']
  chart?: VoyageState['chart']
  /* What he wears, and what was done on which ground; absent while there is nothing to say. */
  gear?: GearState
  deeds?: Deed[]
  /* The water he set free. */
  rivers?: Watered[]
  /* Her ore, and what was done on the rocks of this star's belt. */
  belts?: BeltState
}
