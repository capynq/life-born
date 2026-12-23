/* The room pictograms take on the watch strip, in CSS pixels at UI scale 1. A pictogram's box is 22 wide with its frame, and there are two rows of them, so neighbours in order need half a row's room each. */
export const MARK_ROOM = {
  /* Least distance between neighbours in order (two rows, 24 px each). */
  gap: 12,
  /* Room kept per pictogram in the stage it is in, before the oldest beats give way. */
  step: 16,
  /* Half a pictogram: the first and the last stay whole inside the track. */
  edge: 11,
  /* The stage it is in always keeps this many. */
  least: 3,
} as const

/* The track's size before it is first measured. */
export const TRACK_SIZE = { width: 600, scale: 1 } as const
