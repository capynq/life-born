import type { Region } from '../../engine/region'
import type { CivWorld } from '../../systems/civ/types'
import { candidatesOf } from '../life/facts'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { presentPlanets } from './refresh'
import type { CivState } from './types'

export const NO_SLOT = -1

/* The planet slot a settled light shows its colony on, a pure function of the host's system record: among the planets the host keeps, the worlds that could carry life (rocky or icy, 0.2 Earth masses or more) are the choices, one that has ever been habitable (it has a life entry) before one that has not, the lowest slot first; the owner's own home slot is left out on the light it calls home. -1 when the host is gone or no such world is kept. */
export function colonySlotOf(region: Region, state: CivState, w: CivWorld, light: number, owner: number): number {
  const hostId = state.host[light]
  if (hostId < 0) {
    return NO_SLOT
  }
  const record = region.component<SystemRecord>(SYSTEM_COMPONENT).get(hostId)
  if (record === undefined) {
    return NO_SLOT
  }
  const civ = owner >= 0 ? w.civs[owner] : undefined
  const home = civ !== undefined && civ.home === light ? civ.slot : NO_SLOT
  const candidates = candidatesOf(region.seed, record.sysId)
  let best = NO_SLOT
  let bestHabitable = false
  for (const p of presentPlanets(region, record)) {
    if (((candidates >>> p.index) & 1) === 0 || p.index === home) {
      continue
    }
    const habitable = record.life?.some((entry) => entry.slot === p.index) === true
    if (best === NO_SLOT || (habitable && !bestHabitable) || (habitable === bestHabitable && p.index < best)) {
      best = p.index
      bestHabitable = habitable
    }
  }
  return best
}
