export const RESUME_GATE = {
  /* The longest the clock stays at rest, in wall ms, once the first frame is read, if no frame ever shows the commanded pace. A worker at rest takes it at once. */
  maxMs: 4000,
  /* The share by which frame.paceScale may still stand above the commanded scale when the clock starts: rounding only. */
  scaleTolerance: 0.001,
} as const
