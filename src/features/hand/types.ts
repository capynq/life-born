import type { HandPower } from '../../systems/hand'

export const HAND_ID = 'hand'

/* Why a command missed, beside the rule refusals of HAND_REFUSAL (systems/hand.ts, 0 to 12) that a changed world can now give: `changed`, the world moved on since the preview (its key differs); `catchingUp`, a host whose impact schedule is still being folded; `mindsPending`, a civ founding for this world still waits (MINDS HAVE JUST ARISEN). */
export const HAND_MISS = { changed: 20, catchingUp: 21, mindsPending: 22 } as const

/* `featureState.hand`, created by the first power that lands or misses: sparks spent on applied powers (only grows), and the answer to the last command, [seq, 1 applied or 0 missed, reason]. */
export interface HandState {
  spent: number
  last: [number, number, number]
}

/* The target of a power: the host star or white dwarf, its system, the planet slot and the moon (-1 for the planet). */
export interface HandTarget {
  hostId: number
  sysId: number
  slot: number
  moon: number
}

export interface HandCommand extends HandTarget {
  seq: number
  power: HandPower
  /* The shield's fromBin, or the climate's direction (+1 warmer, -1 cooler). */
  arg: number
  /* The preview's outcome key: the command applies only on an exact match. */
  expect: number[]
}

declare module '../../engine/commands' {
  interface CommandMap {
    hand: HandCommand
  }
}
