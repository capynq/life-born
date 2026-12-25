/* The worker makes surfaces this long at a time, then looks whether a picture is asked for. */
export const WORK_MS = 8

/* So many worlds keep their surface at once, the nearest to her first. */
export const HELD_MOST = 36

/* So many of them, the most wanted, have their ground and clouds made as fine as a globe of this radius reads them, before she is there. */
export const FINE = { worlds: 3, r: 190 }

/* No picture is made larger than this radius: what is nearer is seen larger than its picture. */
export const GLOBE_MOST = 430

/* A picture asked for again although nothing but the light and the turning moved: so often at most, and one larger than `FRESH_R` less often, as its cost grows. */
export const FRESH_S = 0.1
export const FRESH_R = 190

/* The first world shows her its open side: so many ways it may be turned, every which cell is read, and what sea and both together are worth against land. */
export const OPEN_SIDE = { ways: 48, stride: 2, sea: 1.5, both: 2 }

/* By night the ground is not gone: it shows this share of its colours by day, bluer, and the flat dark that lies there now goes down by `under`, in full where it is `soft` darker than half its light by day. */
export const NIGHT = { r: 0.17, g: 0.21, b: 0.33, under: 0.6, soft: 24 }

/* Sizes of buffers go in steps of this many cells, so that they can be used again. */
export const BUFFER_STEP = 4096

/* A sheet reaches so far past a world's rim, in its radii and in cells; the sun's further, for its arches. */
export const PAD = { share: 0.06, cells: 4, sun: 0.6 }

/* How solid a cell of a sheet is: the body itself, or light laid over what is behind. */
export const SOLID = 255
export const LIGHT = 128

/* The share of the sun's radius that is solid. */
export const SUN_SOLID = 0.985
