import type { AskOption } from './civAsks'
import type { CivIcon } from './civIcons'

/* A question of a people (LB-9 C5) as the people's card shows it. */
export interface AskItemView {
  key: string
  tp: number
  icon: CivIcon
  title: string
  question: string
  options: readonly AskOption[]
  left: string
  /* The answer that stands pressed: the one the player sent (-1 for "let them decide") or the one they took themselves; null for none. */
  sent: number | null
  /* It takes no answer any more; `said` tells why, in the question's place. */
  over: boolean
  said: string
}

/* Another people that waits for an answer. */
export interface AskOtherView {
  key: string
  name: string
  hue: string
  emblem: string
  title: string
  left: string
}

export interface AskView {
  civ: number
  item: AskItemView
  /* The other peoples that wait. */
  others: readonly AskOtherView[]
}
