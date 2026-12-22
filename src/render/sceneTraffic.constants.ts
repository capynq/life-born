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

/* A path bulges away from the star by this share of its length (a transfer arc); a moon hop and a shuttle by MOON_BEND, to one side. */
export const HOP_BEND = 0.22
export const MOON_BEND = 0.3
/* Builders aim at the shell within this many radians either side of their world's direction, and between BUILDER_DEPTH and 1 of its radius; they fly in a convoy, BUILDER_GAP_PX apart, as many as fit in CONVOY_SHARE of the lane (the rest wait at their world while the lane is short on screen), so the convoy keeps a gap behind it. */
export const BUILDER_SPREAD = 0.8
export const BUILDER_DEPTH = 0.88
export const BUILDER_GAP_PX = 13
export const CONVOY_SHARE = 0.5

/* A craft is a warm white swept dart on its heading, HULL_PX long and up to five px across, notched at the back by HULL_NOTCH_PX: CRAFT_INKS[0] its nose, [1] its wings; then one tail pixel per CRAFT_TAIL_INKS from TAIL_FROM_PX behind the nose, fading through sand to dark. Warm, because the people's hues are kept out of the stars' warm band (civInk.ts), so a craft never melts into its people's collectors, arcs or routes; the open dart tells it from a warm star's dot, a small world's mark and a comet's round head, and its tail runs along its path, not away from the star. It never paints within CRAFT_CLEAR_PX of a world. A launch's vessel is a 3 x 3 hull with LEG_TAIL_PX of trail. Where a craft leaves or reaches a body, the clear edge round the body blinks for the last and first BLINK_PX of the trip. Nothing is drawn under CRAFT_MIN_ALPHA of the system view, and a shuttle not while its ring is under SHUTTLE_MIN_PX. */
export const HULL_PX = 3
export const HULL_NOTCH_PX = 1.2
export const CRAFT_INKS: readonly number[] = [MAP_INK.hatch, C.starPale]
export const TAIL_FROM_PX = 2
export const CRAFT_TAIL_INKS: readonly number[] = [C.sand, C.sand, C.desert, C.desert, C.ochre, C.ochre, C.darkRock]
export const BLINK_PX = 2
export const LEG_TAIL_PX = 11
export const CRAFT_MIN_ALPHA = 0.35
export const SHUTTLE_MIN_PX = 7
export const CRAFT_CLEAR_PX = 1
/* A launch's leg runs from its world to LEG_REACH x the system's outermost drawn orbit, at least LEG_MIN_PX. */
export const LEG_REACH = 1.3
export const LEG_MIN_PX = 40

/* Real trips (the watched system's rows, sceneTrips.ts): a lane is drawn from its rows once one trip lasts PROMOTE_S wall seconds at the clock's pace, and goes back to the flow under DEMOTE_S (trafficHandover.ts). A lost trip ends in a small dim flash at its place for FLASH_S wall seconds: FLASH_INKS from its first pixel outward. A craft is hovered within TRIP_HOVER_PX framebuffer pixels of its head. */
export const PROMOTE_S = 1.5
export const DEMOTE_S = 1.2
export const FLASH_S = 0.9
export const FLASH_INKS: readonly number[] = [C.sand, C.ochre, C.darkRock]
export const TRIP_HOVER_PX = 4
/* A hovered trip's craft flies on under a still pointer: its words stay for TRIP_HOLD_S wall seconds while the pointer moves less than TRIP_HOLD_PX framebuffer pixels and the craft is still drawn. */
export const TRIP_HOLD_S = 2.5
export const TRIP_HOLD_PX = 2
