import type { Region } from '../../engine/region'
import { END } from '../../systems/civ/config'
import { seatOf } from '../../systems/civ/seat'
import type { Civ } from '../../systems/civ/types'
import { peopleEnded } from '../life/peopleEnd'
import { SYSTEM_COMPONENT, type SystemRecord } from '../planetSystems/types'
import { civStateOf } from './state'

/* A home people that ended by its own hand or faded while still seated on the world it was born on hands that world back to life's own feature (LB-132 slice C), which lowers the minds rung there: a world with nobody on it must be able to found a people again. A breakaway or colony people (no birth slot), a people seated away or seatless (its birth world is not the one it lived on), and every other ending change nothing. Called from the ending's event, at the ending's own year. */
export function lifeAfterEnd(region: Region, civ: Civ, cause: number): void {
  if (cause !== END.self && cause !== END.faded) {
    return
  }
  const seat = seatOf(civ)
  if (civ.parent >= 0 || civ.slot < 0 || seat.light !== civ.home || seat.slot !== civ.slot) {
    return
  }
  const hostId = civStateOf(region).host[civ.home] ?? -1
  const record = hostId < 0 ? undefined : region.component<SystemRecord>(SYSTEM_COMPONENT).get(hostId)
  if (record !== undefined) {
    peopleEnded(region, hostId, record, civ.slot)
  }
}
