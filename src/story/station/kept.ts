import type { Load } from './loads/carry.constants'
import type { Kind } from './plans/plan'
import type { YardKept } from './yard/growth'

/* What a save keeps of a dark station: what was carried home from it, whether the small one has spent itself, and where that lies. */
export interface StationKept {
  kind: Kind
  /* The planet it goes round, by its slot. */
  slot: number
  got: Load[]
  spent: boolean
  small: { x: number; y: number } | null
  /* What the pilot has done on a living yard. */
  yard?: YardKept
}

export const newStation = (slot: number, kind: Kind = 'watch'): StationKept => ({ kind, slot, got: [], spent: false, small: null })

export const copyOf = (k: StationKept): StationKept => ({
  ...k, got: [...k.got], small: k.small === null ? null : { ...k.small },
  ...(k.yard === undefined ? {} : { yard: { ...k.yard, set: [...k.yard.set] } }),
})
