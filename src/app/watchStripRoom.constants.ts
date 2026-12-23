/* The room pictograms take on the life line, in CSS pixels at UI scale 1. They stand in one row, each in a box 24 wide with its frame. */
export const MARK_ROOM = {
  /* From one to the next, so that two never touch. */
  gap: 26,
  /* Half a pictogram: the first and the last stay whole inside the track. */
  edge: 12,
  /* The stage it is in always keeps this many. */
  least: 3,
} as const

/* The track's size before it is first measured. */
export const TRACK_SIZE = { width: 600, scale: 1 } as const
