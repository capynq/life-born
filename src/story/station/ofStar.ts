import { hash } from '../base/math'
import type { Into } from '../dash/dash.constants'
import type { Needs } from '../flight/needs'
import { helps, spend } from '../grow/spares'
import type { FindsState } from '../hands/finds'
import type { StorySystem } from '../system/storySystem'
import { GIVES, type Load } from './loads/carry.constants'
import { Husks } from './husk/husks'
import { Guards } from './keeper/kept'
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
  /* No people of today has a yard there. */
  empty?: boolean
}

/* The first star with worlds she leaps to has the dark post, and the next one that is new to her the relay. A star keeps what it has; when it is lost with that still untouched, another one has it. After those two a dead yard may be where no people lives now. Nothing is set over what a star already has. */
export function withStation(grown: Stations, system: StorySystem, finds: FindsState, { fresh, stands, empty = false }: Asks): FindsState {
  if (finds.station !== undefined) {
    return finds
  }
  const { starId: star, sysId: sys } = system.facts
  const placed = (was: Stood | undefined): boolean => was !== undefined && (was.taken || was.star === star || stands(was))
  const slot = stationSlot(system)
  if (slot === null) {
    return finds
  }
  const seed = Math.floor(hash(Math.floor(hash(star, sys) * 1e6), slot) * 1e6)
  const is: Kind | null = !placed(grown.station) ? 'watch' : !fresh ? null : !placed(grown.relay) ? 'relay' : Husks.at(seed, empty) ? 'husk' : null
  if (is === null) {
    return finds
  }
  const guard = Guards.of(is, seed, grown.station?.taken === true)
  if (is === 'husk') {
    return { ...finds, station: { ...newStation(slot, is), seed, ...(guard === undefined ? {} : { guard }) } }
  }
  grown[is === 'watch' ? 'station' : 'relay'] = { star, sys, taken: false }
  return { ...finds, station: { ...newStation(slot, is), broken: { seed, mended: [], used: [] }, ...(guard === undefined ? {} : { guard }) } }
}

/* What the voyage has to do with it. */
export interface Tells {
  /* An old chart is read. */
  learn(): void
  /* A relay calls, and is answered. */
  hear(): void
}

/* What was taken from it does its work once it is where it belongs, and what she has no need of yet she keeps. Where on her sill it is to be seen comes back. */
export function setInto(load: Load, needs: Needs, { learn, hear }: Tells): readonly Into[] {
  if (load === 'chart') {
    learn()
  } else if (load === 'tip') {
    hear()
  } else if (load === 'fuel') {
    needs.give({ air: 0, fuel: GIVES.fuel })
    return ['fuel']
  } else if (load === 'iron' || load === 'rich') {
    needs.hold.push(...Array.from({ length: load === 'iron' ? 1 : GIVES.rich }, () => GIVES.shape))
    needs.lit.hull = 1
    return ['plates']
  } else if (load === 'heart' || load === 'kit') {
    if (!helps(load, needs)) {
      needs.spare.push(load)
      return [load]
    }
    spend(load, needs)
    return load === 'kit' ? ['hull'] : ['fuel', 'air']
  }
  return []
}
