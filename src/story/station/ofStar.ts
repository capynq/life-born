import type { Needs } from '../flight/needs'
import type { FindsState } from '../hands/finds'
import type { StorySystem } from '../system/storySystem'
import { GIVES, type Load } from './loads/carry.constants'
import { newStation } from './kept'
import { stationSlot } from './where'

/* Where the dark station of this Story stands, by its star and that star's worlds, and whether its chart was taken. */
export interface Stood {
  star: number
  sys: number
  taken: boolean
}

/* The first star with worlds she leaps to has a dark station, and keeps it. When that star is lost with its chart still on it, another one has it. `stands`: whether that star shines on with the same worlds. */
export function withStation(grown: { station?: Stood }, system: StorySystem, finds: FindsState, stands: (was: Stood) => boolean): FindsState {
  const { station } = grown
  const { starId: star, sysId: sys } = system.facts
  const placed = station !== undefined && (station.taken || station.star === star || stands(station))
  const slot = placed ? null : stationSlot(system)
  if (slot === null) {
    return finds
  }
  grown.station = { star, sys, taken: false }
  return { ...finds, station: newStation(slot) }
}

/* What was taken from it does its work once it is set into her. */
export function setInto(load: Load, needs: Needs, learn: () => void): void {
  if (load === 'chart') {
    learn()
  } else if (load === 'fuel') {
    needs.give({ air: 0, fuel: GIVES.fuel })
  } else if (load === 'iron') {
    needs.hold.push(GIVES.shape)
    needs.lit.hull = 1
  }
}
