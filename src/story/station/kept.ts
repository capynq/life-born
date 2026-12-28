import type { Load } from './loads/carry.constants'
import type { Kind } from './plans/plan'
import type { YardKept } from './yard/growth'
import { copyHome } from './within/deeds/kept'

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
  /* Who built a dead yard, and what lies there: all of it comes from this. */
  seed?: number
  /* What is wrong with a dead one. */
  broken?: BrokenKept
  /* The old one that keeps a dead one; without it there is none. */
  guard?: GuardKept
}

/* Whether it hunts him, or only its light goes about; how often it has set him out; how often it has heard his bottle, and that it keeps that now. */
export interface GuardKept { hunts: boolean; caught: number; thrown?: number; keeps?: boolean }

/* All that is wrong comes from the seed; kept is what of it he has mended, and which cells he has used up, each by its number. */
export interface BrokenKept { seed: number; mended: number[]; used: number[] }

export const newStation = (slot: number, kind: Kind = 'watch'): StationKept => ({ kind, slot, got: [], spent: false, small: null })

export const copyOf = (k: StationKept): StationKept => ({
  ...k, got: [...k.got], small: k.small === null ? null : { ...k.small },
  ...(k.broken === undefined ? {} : { broken: { ...k.broken, mended: [...k.broken.mended], used: [...k.broken.used] } }),
  ...(k.guard === undefined ? {} : { guard: { ...k.guard } }),
  ...(k.yard === undefined ? {} : { yard: { ...k.yard, set: [...k.yard.set], ...(k.yard.home === undefined ? {} : { home: copyHome(k.yard.home) }) } }),
})
