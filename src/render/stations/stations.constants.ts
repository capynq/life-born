import { CIV } from '../../systems/civ/config'

/* A people's stations and the ferries between them and the ground (LB-143). */

/* A station's age: a hut with two wings, a mast with docks, a wheel, a port with arms, a city. */
export const STATION = { hut: 0, mast: 1, wheel: 2, port: 3, city: 4 } as const
export const STATE = { live: 0, dark: 1, broken: 2 } as const

/* The plan a people builds by, for each body of its ships (ships.constants.ts BODY). */
export const PLAN = { tower: 0, beam: 1, orb: 2 } as const
export const PLAN_OF_BODY: readonly number[] = [0, 1, 2, 1, 1, 0, 2, 2, 0, 0]

/* The years of the space age in which a hut becomes a mast and nears a wheel (1 - 1/e of the way): half the usual wait for the leap. */
export const SPACE_AGE_YEARS = (CIV.leapBase + CIV.leapMean) / 2
/* The stages a whole ring adds, and the peak lights that made an ended people's works a port and a city. */
export const RING_STAGES = 4
export const PORT_PEAK = 4
export const CITY_PEAK = 16

/* A station's width in art pixels at the closest zoom as each stage begins, and at the end of the last; it widens between them. */
export const STATION_WIDTH: readonly number[] = [10, 16, 23, 32, 46, 50]
/* The most of its world's radius it is wide, at the hut and for each stage after it. */
export const WORLD_SHARE = 0.27
export const WORLD_SHARE_STAGE = 0.055
/* The world's drawn radius at which stations begin to show, and at which they are whole. */
export const SHOWN_FROM_PX = 5
export const SHOWN_FULL_PX = 11

/* Below MARK_PX a station is one pixel, below PLAN_PX a small cross. */
export const MARK_PX = 2.6
export const PLAN_PX = 7

/* How flat a wheel seen a little from above is, and the seconds and pictures of one turn of it. */
export const SQUASH = 0.36
export const WHEEL_PERIOD = 40
export const WHEEL_STEPS = 48
export const SUNS = 8
export const STATIONS_KEPT = 96
/* The least radius of a wheel with windows. */
export const WINDOWS_FROM = 6
/* What glows: a lamp by day, one at night. */
export const DAY_GLOW = 0.16
export const NIGHT_GLOW = 0.45

/* Break-up: how far the two halves drift, the size of a piece as a part of the width, the share of pieces gone, and the loose ones by stage. */
export const BREAK_X = 0.06
export const BREAK_Y = 0.05
export const PIECE_OF = 10
export const GONE_OF_8 = 2
export const LOOSE = 4
export const LOOSE_STAGE = 3

/* The stations' orbit, in world radii and seconds a turn. A people with no ring has it seen flat and rolled in the picture, low enough that a name over or under the world stays near it (nameReach). With a ring the stations ride on the ring. */
export const ORBIT_REACH = 1.46
export const ORBIT_ROLL = 0.55
export const ORBIT_PERIOD = 90
export const PAIR_TURN = 0.5
/* The ring's share at which they have come onto it. */
export const JOINED_AT = 0.03
/* From which angle between its own place and its place on the ring a station crosses over a pole on its way there, the angle of its full crossing, and how soon in the joining a name leaves it the room (orbitRise). */
export const CROSS_FROM = 1
export const CROSS_FULL = 2.4
export const CROSS_RISE = 8

/* Ferries of a station by its stage, and the wealth from which they all fly: a poorer people's later ones are smaller, down to none. */
export const FERRIES: readonly number[] = [1, 1, 2, 2, 3]
export const FERRIES_WEALTH = 0.4
/* The world's radius at which the first ferry comes in, then each after it. */
export const FERRY_FROM: readonly (readonly [number, number])[] = [[6, 11], [24, 34], [44, 58]]
/* A ferry's round, in lengths of its way: up, at the dock, down, and on the ground. */
export const FERRY_ROUND = { up: 1, dock: 0.45, down: 1, ground: 0.14 } as const
/* A way's length in world radii, and the seconds it takes at every size: a ferry's place never comes from the zoom. */
export const FERRY_WAY = 2.6
export const FERRY_WAY_S = 17
/* The share of the way over which a craft climbs, how long the last straight run into the dock is (in world radii) and the share of the way where it is flown. */
export const CLIMB = 0.6
export const RUN_IN = 0.16
export const RUN_FROM = 0.62
/* From which angle between town and dock a way bends to the side, by how much, and the angle of its full bend. */
export const VIA_FROM = 1
export const VIA_FULL = 2.4
export const VIA_PULL = 0.8
/* The places along a way that are looked at to choose its side, and the least room (wayOut) at which a way in flight keeps the side it has. */
export const SIDE_LOOKS = 12
export const SIDE_WIDTH = 0.5
/* A craft leaves the ground at this share of its length by LIFTED_AT of the way, and is whole at GROWN_AT. */
export const GROUND_SIZE = 0.45
export const LIFTED_AT = 0.05
export const GROWN_AT = 0.35
/* The share of the way down over which a craft turns from its dock, and the look ahead that gives its heading. */
export const TURN_OUT = 0.14
export const LOOK_AHEAD = 0.012
/* The towns looked at for a landing, and the angle between town and dock a way is best at. */
export const TOWNS_TRIED = 24
export const BEST_WAY = 1.1
export const MOST_WAY = 2.2
/* How the turning of the ground is read: over this many seconds, how much of a new reading counts, and the most turns a second. */
export const PACE_OVER_S = 0.5
export const PACE_EASE = 0.5
export const PACE_MOST = 1
/* A way is looked at again when the ground will be this much of a turn from where it was meant to be at its end: no sooner than AIM_AGAIN_S after the last look, and for another town only with AIM_LEAST_S still to fly; it swings over in AIM_S. A town keeps its ferry while it faces the viewer this much, and none farther round the world than AIM_FAR is taken. */
export const AIM_OFF = 1 / 24
export const AIM_AGAIN_S = 4
export const AIM_LEAST_S = 6
export const AIM_S = 4
export const AIM_FACES = 0.2
export const AIM_FAR = 2.6
/* At a fast clock (calmPace.ts): the most turns a second of the ground ferries follow, at which the longest step of one at the closest zoom is about 10 pixels at 60 frames a second; how far, in turns, the real ground may leave theirs behind, and under which share of that pace it is calm again; the seconds they fade in. */
export const FERRY_MOST_SPIN = 0.15
export const SLIP_MOST = 0.04
export const CALM_AGAIN = 0.92
export const FERRY_FADE_S = 1.2
/* The most seconds of the ring's a second that stations ride it by: a turn in 18; and up to how far behind them they wait for their place. */
export const RING_MOST_RUN = 5
export const RING_BEHIND_S = 15
/* Over how long the pace of the globe is read, and the real seconds without a draw from which none is read, as after a tab in the background. */
export const PACE_WATCH_S = 0.4
export const UNSEEN_S = 0.2
/* From this length a craft on the first of its way casts a shadow on the ground. */
export const SHADOW_FROM_PX = 6
export const SHADOW_TO = 0.32
/* The world's radius from which the lights of a landing place show, and those round its middle; and the least a place faces the viewer to be seen. */
export const PAD_FROM_PX = 9
export const PAD_CROSS_PX = 16
export const PAD_WIDE_PX = 26
export const PAD_FACES = 0.12
export const PAD_GLOW = 0.4
export const FERRIES_KEPT = 128
export const HOMES_KEPT = 64
/* More than the worlds of any system. */
export const SLOTS = 32
