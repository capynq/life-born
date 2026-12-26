import type { StillPlan } from './plan'
import { RELAY } from './relay'
import { WATCH } from './watch'

export const PLANS: Record<StillPlan['kind'], StillPlan> = { watch: WATCH, relay: RELAY }
