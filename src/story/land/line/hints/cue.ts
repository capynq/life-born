import type { Cue } from '../../../hints/cue'
import type { Placing } from '../../../hints/placing'
import type { LandScene } from '../../landScene'

/* What is ringed is what the hook would take. */
export const swing = ({ works: { line: { ringed } } }: LandScene, at: Placing): Cue | null => (ringed === null ? null : at.overHim('line'))
