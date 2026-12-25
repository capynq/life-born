import type { AskOtherView, AskView } from '../ask.types'
import type { CivTabView } from '../civTab'
import type { IconName } from '../icons'
import type { PeopleMood } from './peopleText'

export type KeyPicture = { readonly ui: IconName } | { readonly url: string } | { readonly shield: string }

export interface PeopleKeyView {
  /* What the key does; a key of another id never takes its place under the pointer. */
  id: string
  picture: KeyPicture
  label: string
  does: string
  tip: string
  /* `on` and `off` are the two sides of a switch, `wanted` is the key to press now. */
  look: 'plain' | 'wanted' | 'on' | 'off'
  off: boolean
  run(): void
}

export interface PeopleStars {
  stars: number
  /* Won (positive) or lost (negative) a moment ago, 0 for none. */
  delta: number
}

/* What the people's card shows (LB-147): who, how they are, and three things to do about it. */
export interface PeopleCardView {
  people: CivTabView
  mood: PeopleMood
  title: string
  why: string
  icon: string
  stars: PeopleStars | null
  watching: boolean
  keys: readonly [PeopleKeyView, PeopleKeyView, PeopleKeyView]
  /* Peoples that wait for an answer while the card shows something else. */
  others: readonly AskOtherView[]
  ask: AskView | null
  /* "Let them decide" of a question whose answers fill the three keys. */
  let: PeopleKeyView | null
}
