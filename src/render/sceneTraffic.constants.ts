import { MAP_INK } from './civInk'
import { C } from './palette'

/* In-system craft as the system view draws them (LB-133 step 6). */

/* A hop between two worlds lasts its Hohmann transfer round the star (from the two orbits and the star's mass); a hop to a moon and a shuttle to a ring habitat are taken as these many years (days, a convention: the drawn moon orbits are not to scale). */
export const MOON_HOP_YEARS = 4 / 365
export const SHUTTLE_YEARS = 0.5 / 365

/* Lanes: at most MAX_MOON_LANES of the seat's moons; NEAR_WORLDS of the worlds nearest the seat at hop reach 1 and at most MAX_HOP_LANES at reach 2; MAX_SHUTTLES shuttles on a ring; builders from one world. */
export const MAX_MOON_LANES = 2
export const NEAR_WORLDS = 2
export const MAX_HOP_LANES = 5
export const MAX_SHUTTLES = 3

/* A craft crosses the screen at its lane kind's speed in CSS pixels a second, whatever the clock and the zoom, unless its real trip is slower to watch (a slow clock), and never under MIN_SPEED_PX. A lane's place is carried from frame to frame, so a zoom or a clock change never moves a craft along its lane; a gap in the flow clock over MAX_STEP_S (a stall, a load) is not flown. */
export const HOP_SPEED_PX = 24
export const MOON_SPEED_PX = 14
export const SHUTTLE_SPEED_PX = 12
export const BUILDER_SPEED_PX = 18
export const MIN_SPEED_PX = 12
export const MAX_STEP_S = 0.5

/* A path between worlds goes round their star (a transfer arc) and stands out by up to half this share of its chord; a moon hop and a builder's bulge by MOON_BEND and BUILDER_BEND of their length, always to the same side. */
export const HOP_BEND = 0.22
export const MOON_BEND = 0.3
export const BUILDER_BEND = 0.22
/* A trip keeps the way round the star it set out on while its worlds move. A flow craft whose way has wound past TURN_MOST radians, as a fast clock winds it, fades out over FADE_DRAWS draws and stays undrawn until its next trip, so none switches its way or circles the star; a real trip keeps its way. */
export const TURN_MOST = 2 * Math.PI
export const FADE_DRAWS = 8
/* Builders aim at the shell within this many radians either side of their world's direction, at BUILDER_DEPTH of its radius. */
export const BUILDER_SPREAD = 0.8
export const BUILDER_DEPTH = 0.88

/* A craft goes round the world it leaves and the one it reaches (craftWay.ts), in that world's own radii: from ORBIT_LOW behind it (each lane ORBIT_STEP further out than the last, ORBIT_STEPS of them) out to ORBIT_LEAVE, or as far as ORBIT_SHARE of the way to the other world allows, but at least ORBIT_ROOM past the low orbit. The orbit is seen from a little above, ORBIT_FLAT as high as it is wide, and opens to the round as the craft leaves. Speeds and spacings take a round to be NOMINAL_TURN of a turn. */
export const ORBIT_LOW = 1.32
export const ORBIT_STEP = 0.13
export const ORBIT_STEPS = 4
export const ORBIT_LEAVE = 2.6
export const ORBIT_SHARE = 0.92
export const ORBIT_ROOM = 0.05
export const ORBIT_FLAT = 0.287
export const NOMINAL_TURN = 0.55
/* The ring's shuttles climb from behind their world, across its face, to the ring's right-hand end, as wide as the ring's mark on the map and, from DOCK_BLEND times Z0, as the globe draws it. They come in as their ring grows from SHUTTLE_FROM_PX to SHUTTLE_FULL_PX. */
export const SHUTTLE_LOW = 1.1
export const DOCK_BLEND = 1.5
export const SHUTTLE_FROM_PX = 6
export const SHUTTLE_FULL_PX = 11
/* A moon's craft come in as its path goes this many pixels past where the moon first shows. */
export const MOON_LANE_FULL_PX = 5

/* A real trip keeps its hours, but takes at least SLOW_SHARE of them round each world, so it is seen to leave and to arrive. */
export const SLOW_SHARE = 0.16

/* As a lane is drawn longer more craft fly it: each doubling of its room, GAP_PX of lane to a craft, halves the gaps, up to MOST_LEVELS times, and the new ones grow in from a speck. A craft stands off its even place by up to JITTER of its gap and differs in length by up to SIZE_VARIES, so no two in a row look like a pattern. */
export const GAP_PX = 380
export const MOST_LEVELS = 3
export const JITTER = 0.75
export const SIZE_VARIES = 0.12

/* A world under FACE_FROM_PX in radius keeps its whole disc clear of craft; craft pass before its face as it grows from there to FACE_FULL_PX. */
export const FACE_FROM_PX = 8
export const FACE_FULL_PX = 18
/* How near a disc comes to the hull of a thing the pointer can name before it counts for it (coverAt), in px: more than the hover's own margin (worksHover.constants.ts). */
export const COVER_ROOM_PX = 4
/* Each way keeps this share of a hull to its right of the lane. */
export const KEEP_RIGHT = 0.6
/* The common dart: a warm white swept shape, notched at the back. Warm, because the people's hues are kept out of the stars' warm band (civInk.ts), so a craft never melts into its people's collectors, arcs or routes; the open dart tells it from a warm star's dot, a small world's mark and a comet's round head. The trail behind any craft fades through sand to dark, TRAIL_PX long behind a dart and longer behind a longer hull. */
export const DART_NOTCH = 1.2
export const DART_INKS: readonly number[] = [MAP_INK.hatch, C.starPale]
export const SPECK_INKS: readonly number[] = [C.darkRock, C.ochre, C.sand]
export const SPECK_STEPS: readonly number[] = [0.35, 0.9, 1.4]
export const TRAIL_INKS: readonly number[] = [C.sand, C.sand, C.desert, C.desert, C.ochre, C.ochre, C.darkRock]
export const TRAIL_PX = 6
export const LEG_TRAIL_PX = 11
export const FLOW_BURN = 0.45
export const TRIP_BURN = 0.7
export const LEG_BURN = 1
/* A launch's leg runs from its world to LEG_REACH x the system's outermost drawn orbit, at least LEG_MIN_PX, at an even speed unless it leaves a slip. */
export const LEG_REACH = 1.3
export const LEG_MIN_PX = 40
/* The share of its leg in which a ship that leaves a slip comes to its full length, still on the slip. */
export const LEG_GROWS = 0.08

/* Real trips (the watched system's rows, sceneTrips.ts): a lane is drawn from its rows once one trip lasts PROMOTE_S wall seconds at the clock's pace, and goes back to the flow under DEMOTE_S (trafficHandover.ts). A lost trip ends in a small dim flash at its place for FLASH_S wall seconds: FLASH_INKS from its first pixel outward. A craft is hovered within TRIP_HOVER_PX framebuffer pixels of its middle, or half its length. */
export const PROMOTE_S = 1.5
export const DEMOTE_S = 1.2
export const FLASH_S = 0.9
export const FLASH_INKS: readonly number[] = [C.sand, C.ochre, C.darkRock]
export const TRIP_HOVER_PX = 4
/* A hovered trip's craft flies on under a still pointer: its words stay for TRIP_HOLD_S wall seconds while the pointer moves less than TRIP_HOLD_PX framebuffer pixels and the craft is still drawn. */
export const TRIP_HOLD_S = 2.5
export const TRIP_HOLD_PX = 2
