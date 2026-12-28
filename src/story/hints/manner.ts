import type { Cue, Tells } from './cue'
import { AHEAD_WAY, DOWN_WAY, HATCH, LEAN_WAY, MANNERS, ON_WORLD, THERE, TOOL_SIGNS, type Sign, type Way } from './hints.constants'

const hatch = (film: Cue['film']): boolean => film === 'hullOut' || film === 'hullBoard'

/* How the mouse does it: a world in the sky is looked at with the button that also sends her there, all else as the act has it. */
export const mouseWay = ({ act, film }: Pick<Cue, 'act' | 'film'>): Way => (film === 'sweep' ? ON_WORLD : film === 'aboard' ? MANNERS.aboard.mouse : hatch(film) ? HATCH : MANNERS[act].mouse)

/* And how the keys do: what is too far off is walked to first, and what another tool does wants that one in hand. */
export function keyWay({ act, film, far, first }: Pick<Cue, 'act' | 'film' | 'far' | 'first'>): Way {
  if (far === true) {
    return THERE
  }
  if (first !== undefined) {
    return { key: first.key, how: 'press' }
  }
  return hatch(film) ? HATCH : film === 'lean' ? LEAN_WAY : film === 'down' ? DOWN_WAY : film === 'ahead' ? AHEAD_WAY : film === 'aboard' ? MANNERS.aboard.keys : MANNERS[act].keys
}

/* The picture beside the tool's key; what has a reel is the line. */
export const signOf = (gear: Tells['gear']): Sign => (gear?.reel == null ? TOOL_SIGNS[gear?.chosen ?? ''] ?? 'spark' : 'hook')
