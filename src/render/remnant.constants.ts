import { C } from './palette'

/* Colours and proportions of black holes and neutron stars (LB-134), taken from the approved sheets in docs/design/2026-12-22-art-redesign/holes. Lengths of a hole are in M (its shadow is 3 sqrt 3 M), those of a neutron star in its own radius R. */

export const FIRE = [C.maroon, C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white] as const
export const TORN_GAS = [C.indigo, C.ocean, C.steel, C.starBlue, C.starWhiteBlue, C.white, C.white] as const
export const JET_GAS = [C.indigo, C.ocean, C.oceanShallow, C.cyan, C.ice, C.white] as const
export const DUST_GLOW = [C.void, C.abyss, C.deep, C.navy, C.indigo, C.slate, C.steel] as const
export const QUIET_RING = [C.sand, C.starYellow, C.starPale] as const
export const FAR_STARS = [C.slate, C.steel, C.steel, C.haze, C.mist] as const

export const HOT_CRUST = [C.starBlue, C.starWhiteBlue, C.starWhiteBlue, C.white, C.white] as const
export const MAGNETAR_CRUST = [C.orchid, C.starWhiteBlue, C.white, C.white] as const
export const BEAM_LIGHT = [C.indigo, C.teal, C.cyan, C.ice, C.white] as const
export const FIELD_LIGHT = [C.plum, C.violet, C.orchid, C.starWhiteBlue, C.white] as const
export const EMBER_RING = [C.maroon, C.starRed, C.starOrange, C.starYellow, C.starPale] as const
/* A quiet star's crust and the glow of its poles, from ages old (0) over later (1) to just quiet (2). */
export const COOL_CRUST = [
  [C.abyss, C.deep, C.navy, C.slate, C.steel],
  [C.abyss, C.navy, C.slate, C.steel, C.haze],
  [C.deep, C.slate, C.steel, C.haze, C.mist],
] as const
export const POLE_GLOW = [
  [C.abyss, C.maroon, C.maroon, C.starDeepRed, C.starDeepRed, C.starRed],
  [C.maroon, C.starDeepRed, C.starRed, C.starRed, C.starOrange, C.starYellow],
  [C.starDeepRed, C.starRed, C.starOrange, C.starYellow, C.starPale, C.white],
] as const

/* One turn of the slow clock every moving part runs on, in wall seconds. */
export const CALM_S = 6

/* When a hole is quiet, sipping or feeding: its Eddington ratio, FrameData.feed. */
export const SIP_FROM = 1e-4
export const FEED_FROM = 0.01

/* A neutron star's facts (game mass, game seconds): born at NS_BIRTH_MASS, so anything heavier has swallowed a companion. */
export const SPUN_UP_MASS = 4.201
export const MAGNETAR_PROGENITOR = 50
export const MAGNETAR_AGE = 60
export const NEWBORN_AGE = 4
export const NEWBORN_FADE: readonly [number, number] = [3, 5]
/* The age where the crust starts to dull and the age where it is as cold as it gets; it cools evenly in log age between them. */
export const COOL_AGES: readonly [number, number] = [200, 1000]

/* The drawn turn of a neutron star, in wall seconds at every clock speed: its true period is under a second, and would strobe. */
export const PULSAR_TURN = { at: 0.2, seconds: 3, power: 0.2, min: 2.6, max: 5 }
export const SLOW_TURN_S = 6

/* The page remembers a torn star for this long: TORN_GAME_S of game time, but on screen never less than the first wall time nor more than the second. A jet stays for JET_HOLD_S after the hole blew. */
export const TORN_GAME_S = 8
export const TORN_WALL_S: readonly [number, number] = [10, 40]
export const JET_HOLD_S = 6

/* How fast what is drawn follows its cause, per wall second. */
export const EASE = { rise: 0.9, fall: 0.45, level: 0.22, axis: 0.15 }
export const LEVEL_DECADES = 4.6
/* A torn star's gas lights the hole at least this much. */
export const TORN_LAMBDA = 0.1

/* How far each part reaches from the centre, for culls and framing: a hole's in shadow radii, a neutron star's in art px at 1 px and in R once that is longer. */
export const HOLE_REACH = { disc: 7, jet: 10.6, torn: 15.2 }
export const NS_REACH = { smallPx: 13, nebula: 6.2, beam: 8, fan: 6.2, wings: 9.2, body: 1.8 }
