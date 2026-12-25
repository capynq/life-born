import type { Load } from './loads/carry.constants'

/* What a save keeps of a dark station: what was carried home from it, whether the small one has spent itself, and where that lies. */
export interface StationKept {
  /* The planet it goes round, by its slot. */
  slot: number
  got: Load[]
  spent: boolean
  small: { x: number; y: number } | null
}

export const newStation = (slot: number): StationKept => ({ slot, got: [], spent: false, small: null })

export const copyOf = (k: StationKept): StationKept => ({ ...k, got: [...k.got], small: k.small === null ? null : { ...k.small } })
