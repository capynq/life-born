import type { Region } from '../../engine/region'
import { seedWhy, actTook, type ActWhy } from '../../systems/acts'
import { claimedBy } from '../../systems/civ/seat'
import { colonySlotOf } from '../civs/colony'
import { civStateOf, civWorldOf, indexOfSys } from '../civs/state'
import { lifeSlotNow, seedLifeAt } from '../life/impact'
import type { SystemHost } from './state'

/* A people has this world: its birth world, seat or lost world, or the one a settled light shows its colony on. */
function peopled(region: Region, sysId: number, slot: number): boolean {
  const w = region.installed.includes('civs') ? civWorldOf(region) : null
  if (w === null) {
    return false
  }
  const state = civStateOf(region)
  const light = indexOfSys(region, state, sysId)
  if (light < 0) {
    return false
  }
  if (claimedBy(w, light, slot) >= 0) {
    return true
  }
  const owner = w.lights.owner[light]
  return owner >= 0 && colonySlotOf(region, state, w, light, owner) === slot
}

export function seedAct(region: Region, host: SystemHost, slot: number): ActWhy {
  const { there, entry } = lifeSlotNow(region, host.index, host.record, slot)
  if (!there) {
    return 'noWorld'
  }
  const why = seedWhy(entry?.mode ?? 0, entry?.rung ?? 0, peopled(region, host.record.sysId, slot), entry?.carried === true)
  if (actTook(why)) {
    seedLifeAt(region, host.index, host.record, slot)
  }
  return why
}
