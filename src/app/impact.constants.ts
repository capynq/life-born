import { IMPACT_WATCH } from '../config'

/* LB-129 page constants. The reach is how far out a comet is drawn and picked: REACH_FULL (fully) to REACH_EDGE (faded out) times the larger of the outermost drawn orbit and the comet's own drawn distance at the clock's lead before the hit over REACH_FULL / REACH_LEAD, so the whole held fall is always drawn. The afterglow is how long a landed impactor stays for the flash; the shown alpha is the system-view alpha from which the watched host's impactors are held and drawn (the one at which planets are picked); the incoming step is the span of years used to read the direction a comet arrives from. */
export const IMPACT_AFTERGLOW_MS = 4000
export const IMPACT_REACH_FULL = 3.5
export const IMPACT_REACH_EDGE = 5
export const IMPACT_REACH_LEAD = 1.1 / IMPACT_REACH_FULL
export const IMPACT_SHOWN_ALPHA = 0.5
export const IMPACT_INCOMING_STEP_YEARS = 0.25
/* The page's one read of the worker's watch numbers (config IMPACT_WATCH): the lead the clock is held before a hit, and the rate it is held at. */
export const IMPACT_LEAD_YEARS = IMPACT_WATCH.leadYears
export const IMPACT_WATCH_YEARS_PER_SECOND = IMPACT_WATCH.yearsPerSecond
