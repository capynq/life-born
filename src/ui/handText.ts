import { HAND_MISS } from '../features/hand/types'
import { LOSS } from '../systems/civ/seat'
import { HAND_REFUSAL } from '../systems/hand'

/* The hand's few words (LB-8 page): short plain lines in mixed case, one per reason a power is refused or a command missed, and the consequence lines the preview's pictures cannot say. */

export const NOT_ENOUGH_SPARKS = 'Not enough sparks'

export const REFUSAL_LINE: Readonly<Record<number, string>> = {
  [HAND_REFUSAL.notYet]: 'Not on this kind of world yet',
  [HAND_REFUSAL.noTarget]: 'Only for rocky and icy worlds',
  [HAND_REFUSAL.gone]: 'This world is gone',
  [HAND_REFUSAL.forming]: 'Still forming',
  [HAND_REFUSAL.iceShell]: 'Its ice shell would take the hit',
  [HAND_REFUSAL.onlyMicrobes]: 'Only microbes here: nothing to set back',
  [HAND_REFUSAL.nothingToDeliver]: 'Nothing to bring: it has water and air',
  [HAND_REFUSAL.tooSmall]: 'Too small to hold an ocean',
  [HAND_REFUSAL.nudgedTwice]: 'Already nudged twice this way',
  [HAND_REFUSAL.endsLife]: 'A nudge would end its life',
  [HAND_REFUSAL.shieldStrong]: 'Its shield is still strong: renew it near the end',
  [HAND_REFUSAL.late]: 'That window has passed: try again',
  [HAND_MISS.changed]: 'The world changed: here is what it would do now',
  [HAND_MISS.catchingUp]: 'Still catching up: try again in a moment',
  [HAND_MISS.mindsPending]: 'Minds have just arisen here',
}

export function refusalLine(code: number): string {
  return REFUSAL_LINE[code] ?? 'Not possible now'
}

export const POWER_NAME = { comet: 'Comet', shield: 'Shield', warmer: 'Warmer', cooler: 'Cooler' } as const

export const POWER_TIP = {
  comet: 'Send a comet: water, air or a head start for life, or a hit that sets life back',
  shield: 'Shield it from big impacts for a while',
  warmer: 'Nudge its climate one step warmer, for good',
  cooler: 'Nudge its climate one step cooler, for good',
} as const

export const BUDGET_TIP = 'Sparks: you earn them from firsts of life and civilisations, and from the life of worlds you save'

export const STATE_LINE = {
  sending: 'On its way',
  paused: 'Lands when time runs',
  landed: 'Done',
  asking: 'Looking…',
} as const

const COMET_LINE: Readonly<Record<string, string>> = {
  water: 'Oceans form',
  air: 'Its air comes back',
  organics: 'A head start for first life',
  redraw: 'Its microbes live on; their stalled climb is drawn again',
}

export function cometLine(kind: string, fallTo: number): string {
  if (kind === 'reset') {
    return fallTo >= 1 ? 'Deep microbes survive; life climbs again from them' : 'All life here ends'
  }
  return COMET_LINE[kind] ?? ''
}

/* A civ's consequence (powers design 2.4), with its title ("The Kelani") and the seat's name when the capital moves. */
export function civLine(title: string, branch: number, crisis: boolean, seat: string): string {
  const tag = crisis ? ' and face a crisis' : ''
  switch (branch) {
    case LOSS.ends:
      return `${title} have not left their world: they end`
    case LOSS.inwardEnds:
      return `${title} end`
    case LOSS.brinkPending:
      return `${title} are already at their brink`
    case LOSS.darkAge:
      return `${title} fall into a dark age`
    case LOSS.brink:
      return `${title} reach their brink: a turning point`
    case LOSS.seatMoves:
      return `${title} lose their world; their capital moves to ${seat}${tag}`
    case LOSS.seatless:
      return `${title} keep their stars, with no world to call home${tag}`
    default:
      return ''
  }
}

export const waitsLine = (title: string): string => `${title} must wait longer to come back`
export const shieldLine = (n: number): string => (n === 0 ? 'No big impact is due; it still stops any comet shower' : `Stops ${n} big ${n === 1 ? 'impact' : 'impacts'} on the way, and any comet shower`)
export const WATER_AT_STAKE = 'It also stops any water a hit would bring'
export const SHIELDED_COMET = 'Shielded, but your comet still lands'
export const forecastLine = (span: string, longer: boolean): string => (longer ? `Stays habitable ${span} longer as its star ages` : `Stops being habitable ${span} sooner as its star ages`)
export const tempLine = (fromK: number, toK: number): string => `Warmth ${Math.round(fromK)} K, then ${Math.round(toK)} K`
export const BECOMES_HABITABLE = 'It becomes habitable'
export const STOPS_HABITABLE = 'It stops being habitable'
