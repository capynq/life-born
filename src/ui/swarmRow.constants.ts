import { C } from '../render/palette'

/* The swarm picture on the star card: 21 x 21 art pixels (SMALL_ART), the star's radius, the collector ring's radius and dot count, the star's tone as the share caught rises (yellow, orange, red, deep red, then the dull wine red of a star nearly wrapped), and the empty ring's grey. */
export const SWARM_ART = 21
export const SWARM_STAR_R = 4.5
export const SWARM_RING_R = 8.5
export const SWARM_COLLECTORS = 28
export const SWARM_STAR_TONES: readonly number[] = [C.starYellow, C.starOrange, C.starRed, C.starDeepRed, C.rust]
export const SWARM_EMPTY_HEX = '#232c48'
