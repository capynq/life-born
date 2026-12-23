import { MAP_INK } from './civInk'
import { C } from './palette'

/* The star swarm's hexagon plates (LB-133, owner 2026-12-22, design A). The plates are the PLATE_COUNT cells of one icosahedral lattice (PLATE_LATTICE_F steps an edge: 80 hexagons and 12 pentagons), shared by every swarm. */
export const PLATE_LATTICE_F = 3
export const PLATE_COUNT = 92
/* Two cells whose middles are closer than this (radians) are neighbours: the next ring starts past 0.6. */
export const PLATE_NEIGHBOUR_RAD = 0.52

/* The lattice as a latitude and longitude map: which cell each texel is in and how far (radians) it is from the seam. A texel is packed as cell << MAP_EDGE_BITS | edge x MAP_EDGE_SCALE. */
export const MAP_LON_BITS = 10
export const MAP_W = 1 << MAP_LON_BITS
export const MAP_H = MAP_W / 2
export const MAP_EDGE_BITS = 7
export const MAP_EDGE_STEPS = 1 << MAP_EDGE_BITS
export const MAP_EDGE_SCALE = 580

/* A swarm's shade tables hold one entry a plate for each band a plate is shaded in, from its seam to its middle: 1 << PLATE_BAND_BITS of them at most. */
export const PLATE_BAND_BITS = 4

/* The view of a sphere under the structure's fixed lean, once for every radius: DISC_HALF samples a radius, each packed as row << DISC_LON_BITS | longitude in 1 / 2^DISC_SUB_BITS of a texel. */
export const DISC_HALF = 384
export const DISC_SUB_BITS = 4
export const DISC_LON_BITS = MAP_LON_BITS + DISC_SUB_BITS

/* The tables are built ahead in slices of this many milliseconds a frame, from the first frame a swarm exists anywhere. */
export const PLATE_PUMP_MS = 1
export const PLATE_PUMP_ROWS = 4
/* How many stars' build orders are kept. */
export const LAYOUT_CAP = 1024

/* The structure's axis leans PLATE_TILT toward the viewer and PLATE_ROLL on the screen, and turns at PLATE_TURN radians a second of the civ clock. */
export const PLATE_TILT = 0.5
export const PLATE_ROLL = 0.22
export const PLATE_TURN = 0.07

/* The build order: by distance from the equator (shifted by BELT_OFFSET so the belt starts on one row), ragged by BELT_RAGGED. From PLATES_WHOLE on every plate stands. */
export const BELT_OFFSET = 0.03
export const BELT_RAGGED = 0.12
export const PLATES_WHOLE = 0.995
/* The plates to come next stand as bare frames close up: those within FRAME_AHEAD of the built share. */
export const FRAME_AHEAD = 0.1
/* A derelict has lost this share of its plates. */
export const DERELICT_HOLES = 0.18

/* The light on the outside: from the upper left, flat on each plate. */
export const PLATE_LIGHT: readonly [number, number, number] = [-0.42, -0.62, 0.66]
export const OUTER_BASE = 0.26
export const OUTER_LIT = 0.46
export const OUTER_SPREAD = 0.13
/* The inside: lit by the star, falling off toward the rim. */
export const INNER_BASE = 0.86
export const INNER_FALL = 0.42
export const INNER_SPREAD = 0.12
export const INNER_SEAM = 0.22
export const INNER_GROOVE = 0.14
export const INNER_DERELICT = 0.32
export const INNER_GLOW = 0.1
export const INNER_GLOW_DERELICT = 0.04

/* A seam is SEAM_PX[0] to SEAM_PX[1] pixels either side of the line (R / SEAM_PER_R; on a dot thinner, R x SEAM_SMALL, so the people's colour leads), and light shows through it: the star itself within HOT_REACH of its disc, else the lit far wall, brighter near the star, once the shell is closed enough (SEAM_LIT_FROM to SEAM_LIT_TO of the share). */
export const SEAM_PX: readonly [number, number] = [0.5, 1.5]
export const SEAM_PER_R = 48
export const SEAM_SMALL = 0.035
export const HOT_REACH = 1.15
export const HOT_GLOW = 0.55
export const SEAM_BASE = 0.95
export const SEAM_FALL = 0.62
export const SEAM_GLOW = 0.32
export const SEAM_GLOW_EDGE = 1.1
export const SEAM_LIT_FROM = 0.4
export const SEAM_LIT_TO = 0.7

/* Up to this radius (art px) a plate's panel line and lamp keep their distance from the seam; past it they grow with the plate, so the lamp stays a small light. */
export const FACE_FULL_R = 122
/* The detail of a big shell comes in between these radii (art px): the softer dither, the lit rims, the bevels, grooves and lamps, and the frames of the plates to come. */
export const DETAIL_BAND: readonly [number, number] = [30, 52]
export const SOFT: readonly [number, number] = [0.35, 0.85]
export const RIM_SEAMS = 1.9
export const RIM_HOT_REACH = 1.4
export const INNER_SEAM_REACH = 1.2
export const FRAME_SEAM_REACH = 1.1
export const BEVEL_PX = 5
export const GROOVE_PX = 6.2
export const PANEL_PX: readonly [number, number] = [14, 15.2]
export const LAMP_PX = 20
export const LAMP_SHARE = 0.3
export const BEVEL_LIFT = 0.14
export const GROOVE_DROP = 0.2
export const PANEL_DROP = 0.16

/* The inks: outside, dark to light, in the people's hue (plateInk.ts) or a derelict's greys. */
export const DERELICT_OUTER: readonly number[] = [C.abyss, C.navy, MAP_INK.ended, C.steel, MAP_INK.endedEdge]

/* A derelict's torn-off plates, adrift between DEBRIS_REACH[0] and [1] radii, up to DEBRIS_MAX of them, DEBRIS_SIZE x R across, drifting at DEBRIS_DRIFT of the turn. */
export const DEBRIS_MAX = 16
export const DEBRIS_PER_R = 0.8
export const DEBRIS_REACH: readonly [number, number] = [1.04, 1.46]
export const DEBRIS_FLAT = 0.9
export const DEBRIS_SIZE: readonly [number, number] = [0.8 / 24, 2.5 / 24]
export const DEBRIS_DRIFT = 0.2
export const DEBRIS_INKS: readonly number[] = [C.steel, MAP_INK.ended, MAP_INK.endedEdge]
/* A torn plate big enough to show its form: its sides' distance from the middle and the broken one's share of it, and how flat it lies. */
export const SHARD_FROM_PX = 5
export const SHARD_APOTHEM = 0.87
export const SHARD_BREAK = 0.25
export const SHARD_TILT: readonly [number, number] = [0.5, 1]

/* The 4 x 4 ordered dither's ranks (0 to 15), one row of four packed in 16 bits. */
export const RANK_ROWS = [0xa280, 0x6e4c, 0x91b3, 0x5d7f] as const

/* What the shell's shade tables hold in place of two inks: the seam, its lit rim, no plate, and the frame of the next one; and the inner wall's level where no plate stands. */
export const SEAM = -1
export const RIM = -2
export const HOLE = -3
export const FRAME = -4
export const HOLE_LEVEL = -9

/* The icosahedron the plates are laid out on: its corners and its faces. */
export type Vec = readonly [number, number, number]
const GOLDEN = (1 + Math.sqrt(5)) / 2
export const ICO_CORNERS: readonly Vec[] = [[-1, GOLDEN, 0], [1, GOLDEN, 0], [-1, -GOLDEN, 0], [1, -GOLDEN, 0], [0, -1, GOLDEN], [0, 1, GOLDEN], [0, -1, -GOLDEN], [0, 1, -GOLDEN], [GOLDEN, 0, -1], [GOLDEN, 0, 1], [-GOLDEN, 0, -1], [-GOLDEN, 0, 1]]
export const ICO_FACES: readonly Vec[] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]

/* How many systems' worlds are remembered for swarmed stars drawn outside the roster. */
export const SPECS_KEPT = 256
/* New layouts made in one draw at most, so a map that shows a hundred swarms at once does not stall on them: the rest are plain stars for a frame or a few. */
export const LAYOUTS_A_DRAW = 8
/* The tables' slice of a frame once a system view waits for them. */
export const NEAR_PUMP_MS = 4
