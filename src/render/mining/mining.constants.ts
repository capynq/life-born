import { C } from '../palette'

/* A people's moon bases and miners (LB-143). `grown` is that of its main station: 0 to 2 through the space age, 2 to 5 from the stars on. */

/* The growth from which each of the seat's moons, in the order its trips serve them, has a base; and the share of a colony (colonyRule.ts) a base is as it is founded and after BASE_GROWS more: a few domes and a pad, never a town. */
export const BASE_FROM: readonly number[] = [0.25, 1.4, 2.6]
export const BASE_LEAST = 0.15
export const BASE_MOST = 0.33
export const BASE_GROWS = 2.6

/* The growth from which the nearest giant its trips reach has a scoop, and each one after it; and from which a giant has a second and a third ship, later at each farther giant. */
export const SCOOP_FROM = 0.6
export const SCOOP_NEXT = 1.1
export const SCOOP_SHIPS: readonly number[] = [0, 1.1, 2.8]

/* Rigs of a belt: the first at `from`, another for every `each` more, at most `most`. */
export const RIGS = {
  asteroid: { from: 1.1, each: 0.55, most: 6 },
  kuiper: { from: 2.7, each: 0.8, most: 3 },
} as const

/* A tank station's width in art pixels at the closest zoom as it is new and full grown, the most of its giant's radius it is, and the radius at which it and its ships come in. */
export const DEPOT_WIDTH: readonly [number, number] = [15, 27]
export const DEPOT_SHARE: readonly [number, number] = [0.15, 0.24]
export const SCOOP_FROM_PX = 2
export const SCOOP_FULL_PX = 5
export const SHIP_SHARE = 0.17

/* A rig's width in art pixels on the map; it grows with the craft from there. */
export const RIG_PX = 7
export const RIG_NEAR_ZOOM = 400
export const RIG_EASE = 0.62
export const RIG_SHIP_SHARE = 0.55

/* Below MARK_PX a depot or a rig is one pixel, below PLAN_PX a small cross. */
export const MARK_PX = 2.6
export const DEPOT_PLAN_PX = 7
export const RIG_PLAN_PX = 5
export const SUNS = 8
export const PICTURES_KEPT = 96
export const DAY_GLOW = 0.14
export const NIGHT_GLOW = 0.4

/* The tank station's orbit in the giant's radii, its roll in the picture and its seconds a turn. */
export const DEPOT_REACH = 1.24
export const DEPOT_ROLL = 0.32
export const DEPOT_PERIOD = 170
/* A scoop ship's round in seconds: a stay at the dock, then once round the giant beyond the station, down to the cloud tops and back up. SKIM is how high it flies there; DOWN_BY and UP_FROM the shares of the flight it is down between. */
export const ROUND_S = 58
export const STAY = 0.12
export const SKIM = 1.012
export const DOWN_BY = 0.2
export const UP_FROM = 0.72
/* How much a ship lingers near its dock: 0 flies an even round. */
export const LINGER = 0.72
export const LEAVE_BY = 0.05
export const LOOK_AHEAD = 0.004
/* The wake on the clouds: its length in radians and its inks from the ship on. */
export const WAKE = 0.42
export const WAKE_INKS: readonly number[] = [C.starPale, C.mist, C.haze]
export const SCOOP_BURN = 0.75

/* Rigs keep this many radians between them where the belt has rocks for it. */
export const RIG_APART = 0.5
/* A rig's round in seconds, the share of it at the rock and at the claim, and its claims: rocks that go with it along its orbit, so many of its widths ahead or behind and to the side. */
export const HAUL_S = 26
export const HAUL_REST = 0.16
export const CLAIMS: readonly (readonly [number, number])[] = [[1.9, 0.5], [-1.7, -0.6], [2.6, -0.5]]
/* A ship at its rig lies this many of the rig's widths from its middle. */
export const BESIDE = 0.75
export const CLAIM_FROM_PX = 5
export const HAUL_BURN = 0.35
/* A dark or broken work still shows, dim. */
export const DEAD_MARK = C.slate

/* What a belt's and a giant's works are dealt from. */
export const BELT_SALT = 0x3b17
export const GIANT_SALT = 0x2c91
