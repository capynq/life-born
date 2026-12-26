import type { Cue } from './cue'
import { MANNERS, ON_WORLD, type Way } from './hints.constants'

/* How the mouse does it: a world in the sky is looked at with the button that also sends her there, all else as the act has it. */
export const mouseWay = ({ act, film }: Pick<Cue, 'act' | 'film'>): Way => (film === 'sweep' ? ON_WORLD : MANNERS[act].mouse)
