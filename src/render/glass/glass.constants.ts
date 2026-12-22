/* The stained-glass civilisation map (LB-133, design A of docs/design/2026-12-22-calm-civ-map). Sizes are art pixels, times wall seconds unless they say otherwise. */

/* The ground's lattice reaches this far past the view, so a pan slides settled ground in instead of settling it. */
export const PAD = 24
/* A tick settles one band of rows of this many, and one more for each further CREEP_PX the stars moved since the last tick: on a fast clock the whole ground settles, or its bands would tear apart and trail behind their stars. */
export const BANDS = 4
export const CREEP_PX = 0.5
/* Stars come and go between two ticks but keep their order, so a star is looked for this far on from the last one found. */
export const LOOK_ON = 12
/* Two scales this near are one. */
export const SAME_ZOOM = 1e-6
/* A held star's ground: world units, pixels, and the zooms between which the ground comes in from afar. */
export const REACH_WORLD = 14
export const REACH_PX: readonly [number, number] = [3.4, 18]
export const REACH_ZOOM: readonly [number, number] = [0.05, 0.16]
export const PLATE_REACH = 0.6
export const CORE_REACH_PX = 2
/* A star this far past the view can still lay ground on the lattice's padding. */
export const HELD_MARGIN_PX = PAD + REACH_PX[1] + 2

/* Held stars, lanes and capitals come in one by one between these zooms, each at its own. */
export const SHOWN_ZOOM: readonly [number, number] = [0.05, 0.12]
export const GOLDEN = 0.618034

/* The light of the art under the glass, from which the pane shows the next lighter ink. */
export const GLASS_STEPS: readonly [number, number, number] = [40, 100, 175]
/* How many inks lighter a pane may show: one while the panes are tiny, so a crowded core stays a quiet mosaic, more once they are wide; each people's glass clears at its own zoom between these. */
export const LIFTS = { crowded: 1, open: 2 } as const
export const LIFTS_ZOOM: readonly [number, number] = [0.6, 1.2]
export const LIFTS_SALT = 0x4c

/* The step back: the share of its light the art keeps, more while few stars are held; the zooms it comes in between; and the step it is rounded to, so its tables are few. */
export const DIM = { crowded: 0.42, young: 0.66, chosen: 0.28 } as const
export const DIM_HELD: readonly [number, number] = [4, 90]
export const DIM_ZOOM: readonly [number, number] = [0.06, 0.16]
export const DIM_STEPS = 50
/* How much of the bloom and of the soft gas the step back leaves at its fullest. */
export const GLOW_KEPT = 0.3
export const GAS_KEPT = 0.4
/* A held star keeps its light this far past its disc, a neutron star this far round its point. */
export const KEEP_PX = 1
export const NEUTRON_KEEP_PX = 5

/* A chosen people lights up, and the others lose their colour, over this many seconds; the peoples' view comes and goes over as long. The glow of the chosen glass comes in this many steps, each so many inks lighter. */
export const FOCUS_S = 0.28
/* A people keeps its colour until it has stepped back this far. */
export const LIT_ABOVE = -0.5
export const GLOW_STEPS = 2
export const GLOW_LIFT = [0, 1, 3] as const
/* The band inside a chosen people's edge that stays one ink deeper. */
export const RIM_PX = 3

/* The glass round a star's plates, by pixels out from them: the steps of glassPalette it shines in. */
export const NEST_ZOOM = 0.3
export const NEST_STEPS = [3, 3, 2] as const

/* Room for this many sides at first, and the most kept before the table starts again. */
export const SIDES_FIRST = 64
export const SIDES_MAX = 1000

export const CROWNS_MAX = 8
export const CROWN_ROOM_PX = 40
export const CROWN_KEEP_PX = 32
/* A crown stands this far over its star's disc. */
export const CROWN_OVER_PX = 3

/* War: rebels and loyal stars this near spar with a small spark. */
export const CLASH_REACH_PX = 26
export const CLASH_KEEP_PX = 34
export const CLASH_RATE = 2.2

/* The share ring round an inhabited galaxy, seen from afar: its reach from the held stars' own, and the reach at which it dissolves. */
export const RING_REACH = { share: 0.8, times: 1.15, plus: 4, least: 6 } as const
export const RING_GONE_PX: readonly [number, number] = [34, 62]
export const RING_BAND: readonly [number, number, number, number] = [-1.6, -0.6, 1.4, 2.4]
export const RING_SALT = 0x51
/* No people's arc is shorter than this while the ring has room for it; the length comes out of the stars nobody holds. */
export const RING_ARC_PX = 3
/* Past this much of the screen a galaxy's ring is not looked at. */
export const RING_OFF_PX = 60
/* A galaxy whose stars reached this many times past the size its ring goes at, less than so many seconds ago, is not measured again. */
export const RING_SURE = 1.5
export const RING_SURE_S = 1
/* The lights along a trading people's arc: about this far apart, none on an arc shorter than the second. */
export const RING_LIGHT_GAP_PX = 60
export const RING_LIGHT_LEAST_PX = 6
