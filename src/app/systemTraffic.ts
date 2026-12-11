import { PATTERN } from '../systems/civ/patterns'
import { STAGE, SWARM } from '../systems/civ/config'
import { RING_HABITATS } from '../surface/civLook'
import type { CivInfo } from './civBook'
import { BUILDERS_PER_RATE, BUSY_BY_STAGE, HOPS_BY_STAGE, MAX_BUILDERS, PATTERN_BUSY } from './systemTraffic.constants'

/* The rules of in-system traffic (LB-133 step 6; design 2 and 3): which systems have craft and how many, from the civ tables alone. Pure. A people has hops only from the space age, and none while seatless, in a dark age or after its end; shuttles serve the habitats of its ring; builders stream to a swarm only while the sim's own rule lets it grow. */

export type SeatInfo = Pick<CivInfo, 'stage' | 'pattern' | 'seatHost' | 'seatSlot' | 'ring'>

export interface SeatCraft {
  hops: number
  busy: number
  habitats: number
}

const NONE: SeatCraft = { hops: 0, busy: 0, habitats: 0 }

export function patternBusy(pattern: number): number {
  return pattern < 0 ? 1 : (PATTERN_BUSY[pattern] ?? 1)
}

/* The hops and shuttles round a people's seat world. */
export function seatCraftOf(info: SeatInfo): SeatCraft {
  const hops = HOPS_BY_STAGE[info.stage] ?? 0
  const mul = patternBusy(info.pattern)
  if (hops === 0 || info.seatHost < 0 || info.seatSlot < 0 || mul <= 0) {
    return NONE
  }
  return {
    hops,
    busy: Math.max(1, Math.round((BUSY_BY_STAGE[info.stage] ?? 1) * mul)),
    habitats: Math.floor(Math.min(1, Math.max(0, info.ring)) * RING_HABITATS),
  }
}

/* Whether the sim lets a civ's swarm grow now (systems/civ/swarm.ts swarmPaused, from what the page sees): only a starfaring or inward civ builds; a dark age stops it, as does a civil war or the pulling back after an overreach (phase 1) for a starfaring civ and an uprising for an inward one; a light other than its home stands while it is short. The brink's open ask is not shipped, so a starfaring civ at its brink still shows builders. */
export function swarmGrows(info: Pick<CivInfo, 'stage' | 'pattern'>, phase: number, home: boolean, short: boolean): boolean {
  const p = info.pattern
  if (info.stage === STAGE.starfaring) {
    if (p === PATTERN.darkAge || p === PATTERN.civilWar || (p === PATTERN.overreach && phase === 1)) {
      return false
    }
  } else if (info.stage !== STAGE.inward || p === PATTERN.darkAge || p === PATTERN.inwardUprising) {
    return false
  }
  return home || !short
}

/* The builders on a growing swarm's stream at once: its growth rate by the sim's rule (P times the home rate, an inward civ's faster, another light's at lightRate of it), at BUILDERS_PER_RATE per unit of the starfaring home rate at P 1. None for a finished swarm. */
export function buildersOf(info: Pick<CivInfo, 'stage' | 'P'>, home: boolean, swarm: number): number {
  if (!(swarm > 0) || swarm >= 1) {
    return 0
  }
  const inward = info.stage === STAGE.inward ? SWARM.homeTenthMyr / SWARM.inwardTenthMyr : 1
  const rate = Math.max(0, info.P) * inward * (home ? 1 : SWARM.lightRate)
  return Math.min(MAX_BUILDERS, Math.max(1, Math.round(BUILDERS_PER_RATE * rate)))
}
