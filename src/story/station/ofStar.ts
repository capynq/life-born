import type { Needs } from '../flight/needs'
import type { FindsState } from '../hands/finds'
import type { StorySystem } from '../system/storySystem'
import { GIVES, type Load } from './loads/carry.constants'
import { newStation } from './kept'
import type { Kind } from './plans/plan'
import { stationSlot } from './where'

/* Where a dark station of this Story stands, by its star and that star's worlds, and whether she has had from it what it is there for: its chart, or its voice. */
export interface Stood {
  star: number
  sys: number
  taken: boolean
}

/* The two the other pilot left, each only once. */
export interface Stations {
  station?: Stood
  relay?: Stood
}

/* A star she comes to: whether it is `fresh`, never seen by her from near, and whether another shines on with the same worlds. */
export interface Asks {
  fresh: boolean
  stands(was: Stood): boolean
}

/* The first star with worlds she leaps to has the dark post, and the next one that is new to her the relay. A star keeps what it has; when it is lost with that still untouched, another one has it. Nothing is set over what a star already has. */
export function withStation(grown: Stations, system: StorySystem, finds: FindsState, { fresh, stands }: Asks): FindsState {
  if (finds.station !== undefined) {
    return finds
  }
  const { starId: star, sysId: sys } = system.facts
  const placed = (was: Stood | undefined): boolean => was !== undefined && (was.taken || was.star === star || stands(was))
  const is: Kind | null = !placed(grown.station) ? 'watch' : fresh && !placed(grown.relay) ? 'relay' : null
  const slot = is === null ? null : stationSlot(system)
  if (is === null || slot === null) {
    return finds
  }
  grown[is === 'watch' ? 'station' : 'relay'] = { star, sys, taken: false }
  return { ...finds, station: newStation(slot, is) }
}

/* What the voyage has to do with it. */
export interface Tells {
  /* An old chart is read. */
  learn(): void
  /* A relay calls, and is answered. */
  hear(): void
}

/* What was taken from it does its work once it is where it belongs. */
export function setInto(load: Load, needs: Needs, { learn, hear }: Tells): void {
  if (load === 'chart') {
    learn()
  } else if (load === 'tip') {
    hear()
  } else if (load === 'fuel') {
    needs.give({ air: 0, fuel: GIVES.fuel })
  } else if (load === 'iron') {
    needs.hold.push(GIVES.shape)
    needs.lit.hull = 1
  }
}
