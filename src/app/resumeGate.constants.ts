export const RESUME_GATE = {
  /* The longest the clock stays at rest, in wall ms, once the first frame is read: the worker's ease takes 3 s at most. */
  maxMs: 4000,
  /* How close frame.paceScale must come to the held scale, as a natural-log distance, before the clock runs. */
  scaleTolerance: 0.05,
} as const
