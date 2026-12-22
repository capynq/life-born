import { C } from './palette'

/* The rings of a world (LB-134): broad plates with their own inks and densities, a gap between them, a planet's shadow across them and theirs on the planet. */
export const RING_STEPS = 256
export const RING_PLATES_MIN = 3
export const RING_PLATES_MORE = 3
/* How far a cut between two plates wanders from an even share, how wide it is open, and how wide the main gap at least is, as shares of the ring's width. */
export const PLATE_WANDER = 0.18
export const CUT_HALF = 0.012
export const GAP_HALF = 0.045
export const EDGE_CLEAR = 0.015
export const PLATE_DENSITY = [1, 0.75, 0.9, 0.55, 0.8] as const
/* The innermost plate is the thinnest. */
export const INNER_THIN = 0.65
/* The fine ringlets: this many steps of the table each, brighter or darker by their own chance. */
export const RINGLET_STEPS = 5
export const RINGLET_DARK_FROM = 0.78

/* The inks of the plates, the lit and the dark one: ice, a gas giant's warm dust, its paler ice, and the rubble round a solid world. */
export const RING_INKS = {
  ice: [[C.haze, C.steel], [C.glacier, C.haze], [C.haze, C.slate]],
  warm: [[C.sand, C.ochre], [C.ochre, C.desert], [C.mist, C.haze], [C.sand, C.desert]],
  pale: [[C.mist, C.steel], [C.sand, C.ochre], [C.snow, C.haze], [C.ochre, C.desert]],
  rock: [[C.rock, C.darkRock], [C.desert, C.ochre]],
} as const

/* How much of a lit face shows its lit ink where the light grazes it, and how much more on the side toward the star. */
export const LIT_SHARE = 0.62
export const LIT_TOWARD = 0.35

export const RING_SHADOW = C.navy
/* A ring no star lights, and how much of it shows even that. */
export const RING_UNLIT = C.slate
export const UNLIT_SHARE = 0.4
/* The shadow's edge is this share of the planet's radius soft, and a ring lit from its far face shows this much less. */
export const SHADOW_SOFT = 0.16
export const FAR_FACE_DENSITY = 0.75
/* How much of the light a full plate takes from the clouds under it. */
export const RING_SHADE = 0.75

/* The looks of rings kept at once. */
export const LOOKS_KEPT = 64
/* Where a half of a ring is read to find the ink most of it wears. */
export const HALF_SAMPLES = 24
