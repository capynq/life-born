/* How far (city pixels) from its place in the row a pier looks for its own shore. */
export const PIER_REACH = 24
/* A pier's foot keeps this far from the core's edge, and its tip and crane EDGE_COLS and EDGE_ROWS (types.ts). */
export const PIER_MARGIN = 2
/* A patch of paler sea smaller than this many pixels, alone in deep water, is a speck of the noise and reads as a stray block. */
export const SPECK_PX = 60
