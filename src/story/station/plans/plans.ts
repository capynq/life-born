import type { StillPlan } from './plan'
import { RELAY } from './relay'
import { WATCH } from './watch'

/* The ones that are the same wherever they stand. */
export type Lone = Exclude<StillPlan['kind'], 'husk'>

export const PLANS: Record<Lone, StillPlan> = { watch: WATCH, relay: RELAY }
