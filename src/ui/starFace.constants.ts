/* From this radius (art pixels) a star's picture holds its surface. */
export const SURFACE_FROM_PX = 7
/* A lost world on a card is lit from the upper left. */
export const LOST_LIGHT = { x: -Math.SQRT1_2, y: -Math.SQRT1_2 } as const
/* The largest radius of a star alone in the 48-pixel frame with each thing a rare star wears round it, and the steps a mark comes in by. */
export const MARKED_RADIUS = { disc: 8, soot: 7, bow: 6, dust: 11 } as const
/* In a small picture the star keeps at least this radius (art pixels), and what it wears may run out of the frame; a bow stays inside, or nothing of it is seen. */
export const MARKED_LEAST_PX = { disc: 6.5, soot: 6.5, bow: 4.6, dust: 6.5 } as const
export const MARK_STEPS = 8
