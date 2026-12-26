import type { Cue } from './cue'
import { HATCH, LEAN_WAY, MANNERS, ON_WORLD, type Way } from './hints.constants'

const hatch = (film: Cue['film']): boolean => film === 'hullOut' || film === 'hullBoard'

/* How the mouse does it: a world in the sky is looked at with the button that also sends her there, all else as the act has it. */
export const mouseWay = ({ act, film }: Pick<Cue, 'act' | 'film'>): Way => (film === 'sweep' ? ON_WORLD : hatch(film) ? HATCH : MANNERS[act].mouse)

/* And how the keys do. */
export const keyWay = ({ act, film }: Pick<Cue, 'act' | 'film'>): Way => (hatch(film) ? HATCH : film === 'lean' ? LEAN_WAY : MANNERS[act].keys)
