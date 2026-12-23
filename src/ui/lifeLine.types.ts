import type { EarlierPeople } from '../app/worldEarlier'
import type { AreaView } from './watchArea'
import type { LaneIcon } from './watchWorldLane'

/* What the life line shows of a people (LB-124 watch, LB-135): its stages, what happened in them, its stars and who came before and after. */
export interface StripSegment {
  stage: number
  icon: string
  tip: string
  state: 'off' | 'on' | 'now'
  weight: number
  fill: number
  /* Its home world has a snapshot from this stage: a click looks back (LB-124 W4b). */
  look?: boolean
}

export interface StripMark {
  key: number
  kind: string
  year: number
  rare: boolean
  icon: string
  tip: string
  count: number
  left: number
  heard: boolean
  place: unknown
  ask: boolean
  open: boolean
}

export interface StripHeir {
  civ: number
  emblem: string
  tip: string
}

/* One stage block's place on the track (0 to 1) and its years (NaN when unknown): the world lane places its pictures on the same axis. */
export interface StripAxis {
  stage: number
  left: number
  right: number
  from: number
  to: number
}

export interface StripView {
  civ: number
  name: string
  hue: string
  emblem: string
  ended: boolean
  segments: StripSegment[]
  marks: StripMark[]
  now: number
  area: AreaView | null
  count: { stars: number; delta: number; at: number } | null
  heirs: StripHeir[]
  from: { civ: number; emblem: string; tip: string } | null
  axis?: StripAxis[]
  /* The home world's lane (LB-124 W4b), null when the civ is not on the world the page watches. */
  lane?: LaneIcon[] | null
  /* The peoples before this one on its world, oldest first (LB-132 slice B); none for a first people. */
  earlier?: EarlierPeople[] | null
}
