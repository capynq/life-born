import type { Region } from '../../engine/region'
import { seatOf } from '../../systems/civ/seat'
import type { Civ } from '../../systems/civ/types'
import { hostFacts, modeAtAge, modeNow, stateNow } from '../life/facts'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { WARN_SECONDS, type CivState } from './types'

/* A22: a seat world (the birth world while unmoved) that is habitable now and stops being so within 100 Myr on its host's pure light curve. False for a seatless civ. */
export function sunsetNear(region: Region, state: Pick<CivState, 'host'>, civ: Civ): boolean {
  const seat = seatOf(civ)
  if (seat.light < 0 || seat.slot < 0) {
    return false
  }
  const hostId = state.host[seat.light]
  const index = hostId < 0 ? -1 : region.bodies.indexOf(hostId)
  const record = index < 0 ? undefined : region.component<SystemRecord>(SYSTEM_COMPONENT).get(hostId)
  const facts = record === undefined ? undefined : hostFacts(region, index, record)
  const planet = facts?.spec.planets.find((p) => p.index === seat.slot)
  if (facts === undefined || planet === undefined || modeNow(stateNow(facts, planet)) === 0) {
    return false
  }
  return modeAtAge(facts, planet, facts.age + WARN_SECONDS) === 0
}
