import { C } from './palette'

/* The space between the planets (LB-134): orbits, the green zone, the frost line and the belts. All of it is dim ground: it is written only over the inks below, so a star, a world, a craft or a comet keeps its pixels. */
export const GROUND_INKS: readonly number[] = [C.void, C.abyss, C.deep, C.navy, C.indigo, C.taiga]

/* An orbit is baked once in ORBIT_SAMPLES steps and drawn as every other pixel of a navy line; behind its planet the line is whole and climbs to steel over a trail of TRAIL_GAIN / sqrt(x) + TRAIL_LEAST radians, at most TRAIL_MOST, so a fast inner planet trails further. */
export const ORBIT_SAMPLES = 256
export const TRAIL_MOST = 2.4
export const TRAIL_GAIN = 1.5
export const TRAIL_LEAST = 0.35
export const TRAIL_HOT = 0.86
export const TRAIL_WHOLE = 0.35
export const ORBIT_INK = C.navy
export const TRAIL_INK = C.indigo
export const TRAIL_HOT_INK = C.steel
/* The line stops this far from its planet's edge, so a small planet stands clear of its trail. */
export const ORBIT_CLEAR_PX = 2

export const FROST_INK = C.indigo
export const FROST_ALPHA = 0.5
export const FROST_DASH_PERIOD = 6
export const FROST_DASH_ON = 3
export const FROST_MAX_DOTS = 4000
export const HZ_INK = C.taiga
export const HZ_DENSITY = 0.35

export interface BeltLook {
  /* Rocks drawn per rock counted in the spec. */
  rocks: number
  families: number
  gaps: number
  lit: number
  mid: number
  dark: number
  /* A bigger rock's side toward the star. */
  face: number
}

export const BELT_LOOK: Record<'asteroid' | 'kuiper', BeltLook> = {
  asteroid: { rocks: 11, families: 5, gaps: 2, lit: C.rock, mid: C.darkRock, dark: C.crust, face: C.rockyDust },
  kuiper: { rocks: 7, families: 3, gaps: 0, lit: C.steel, mid: C.indigo, dark: C.navy, face: C.steel },
}

/* Rocks gather in families: FAMILY_SHARE of them, within FAMILY_DEPTH of the belt's width of their family's distance and FAMILY_ARC[0] to FAMILY_ARC[0] + FAMILY_ARC[1] radians round its bearing. A gap is GAP_HALF of the width to either side. */
export const FAMILY_SHARE = 0.36
export const FAMILY_DEPTH = 0.2
export const FAMILY_ARC: readonly [number, number] = [0.24, 0.7]
export const GAP_HALF = 0.035
export const GAP_AT: readonly (readonly [number, number])[] = [
  [0.3, 0.12],
  [0.66, 0.12],
]
export const ROCK_TWO_FROM = 0.93
export const ROCK_THREE_FROM = 0.985
export const ROCK_LIT_FROM = 0.86
export const ROCK_MID_FROM = 0.34
/* A belt turns this many radians a second at x = 1, slower further out as x^-1.5. */
export const BELT_TURN = 0.02

/* While a system fades in, its orbits join once it is ORBIT_FROM_ALPHA there, its belts from BELT_FROM_ALPHA and its worlds' own surfaces from WORLD_FROM_ALPHA: so faint that nothing is missed, and what each needs worked out once does not all fall in one frame. */
export const ORBIT_FROM_ALPHA = 0.02
export const BELT_FROM_ALPHA = 0.06
export const WORLD_FROM_ALPHA = 0.12
