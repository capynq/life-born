import type { Cue } from '../../../hints/cue'
import type { Placing } from '../../../hints/placing'
import { boards } from '../../../hands/press/reach'
import { toolDeed } from '../../../hands/press/tool'
import type { LandScene } from '../../landScene'

/* What is ringed is what the hook would take. Where E lifts something or takes him aboard, that is told first. */
export const swing = ({ works: { hands, line: { ringed } } }: LandScene, at: Placing): Cue | null => (ringed === null || toolDeed(hands).does !== 'line' || hands.nearby.thing !== null || boards(hands) ? null : at.overHim('line'))
